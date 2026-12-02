import crypto from 'node:crypto';

const SIGNING_SECRET =
  process.env.AUTH_SESSION_SECRET?.trim() ||
  crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_MAX_FAILURES = 10;

const DEFAULT_ACCOUNTS = {
  iwan: {
    displayName: 'Iwan',
    passwordHash:
      '9da03bbd7061574c98e067385d719591:cf5e0d837fc97999f02708e8a2c6be66fc2422fdce51437bea148f6522caec9c40e18e78712e7e2924b6c3ca4cee3f0e06882ae70c98e7a0218224e21f7ab37a',
  },
  lucky: {
    displayName: 'Lucky',
    passwordHash:
      'a87d33385c2e761fab29a2ab752ab4c0:8d7e8c49c74529a1f4d07625580ddf8cb82fd063f3017970e7cd94040db09b7c29e786a52df40086cc194902c70ef353e5b89c69bdbf2d6f25ea58f3d4b1a672',
  },
};

const failedAttemptsByUser = new Map();

function jsonReply(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(payload),
  };
}

function getConfiguredAccounts() {
  const rawJson = process.env.SALES_ACCOUNTS_JSON?.trim();
  if (!rawJson) return DEFAULT_ACCOUNTS;
  try {
    const parsed = JSON.parse(rawJson);
    const merged = { ...DEFAULT_ACCOUNTS };
    for (const [key, val] of Object.entries(parsed)) {
      if (val && typeof val.passwordHash === 'string') {
        const normalizedKey = key.trim().toLowerCase();
        if (normalizedKey) {
          merged[normalizedKey] = {
            displayName: val.displayName?.trim() || normalizedKey,
            passwordHash: val.passwordHash,
          };
        }
      }
    }
    return merged;
  } catch {
    return DEFAULT_ACCOUNTS;
  }
}

function verifyScryptPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex) return false;

  const derived = crypto.scryptSync(password, saltHex, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function signPayload(payloadBase64) {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(payloadBase64)
    .digest('base64url');
}

function createSessionToken(username, displayName) {
  const payload = {
    username,
    displayName,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  return `${encoded}.${signPayload(encoded)}`;
}

function verifySessionToken(headers) {
  const authHeader = headers?.authorization || headers?.Authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadBase64, signature] = parts;
  if (!payloadBase64 || !signature) return null;

  const expectedSig = signPayload(payloadBase64);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(payloadBase64, 'base64url').toString('utf8')
    );
    if (
      !payload.username ||
      typeof payload.exp !== 'number' ||
      Date.now() > payload.exp
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function validateAppsScriptUrl(rawUrl) {
  const trimmed = rawUrl?.trim() || '';
  if (!trimmed) {
    const err = new Error(
      'Koneksi target Google Sheet (APPS_SCRIPT_URL) belum dikonfigurasi. Deploy google-apps-script/Code.gs dari akun el.property76@gmail.com lalu isi APPS_SCRIPT_URL di Environment Variables Netlify.'
    );
    err.statusCode = 503;
    throw err;
  }

  const parsed = new URL(trimmed);
  const host = parsed.hostname.toLowerCase();
  const isGoogleScriptHost =
    host === 'script.google.com' ||
    host.endsWith('.script.google.com') ||
    host === 'script.googleusercontent.com' ||
    host.endsWith('.script.googleusercontent.com');

  if (parsed.protocol !== 'https:' || !isGoogleScriptHost) {
    throw new Error(
      'APPS_SCRIPT_URL harus menggunakan HTTPS pada domain script.google.com.'
    );
  }

  return parsed.toString();
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return jsonReply(405, { ok: false, error: 'Method not allowed' });
  }

  const reqPath = event.path || '';
  let body = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return jsonReply(400, { ok: false, error: 'Format JSON tidak valid.' });
  }

  if (reqPath.endsWith('/auth/login')) {
    const username =
      typeof body.username === 'string'
        ? body.username.trim().toLowerCase()
        : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      return jsonReply(400, {
        ok: false,
        error: 'Username dan password wajib diisi.',
      });
    }

    const now = Date.now();
    const failState = failedAttemptsByUser.get(username);
    if (
      failState &&
      now - failState.windowStart < LOGIN_WINDOW_MS &&
      failState.count >= LOGIN_MAX_FAILURES
    ) {
      return jsonReply(429, {
        ok: false,
        error:
          'Terlalu banyak percobaan login gagal. Coba lagi beberapa menit lagi.',
      });
    }

    const accounts = getConfiguredAccounts();
    const account = Object.prototype.hasOwnProperty.call(accounts, username)
      ? accounts[username]
      : undefined;

    const isValid = Boolean(
      account && verifyScryptPassword(password, account.passwordHash)
    );

    if (!isValid || !account) {
      const nextCount =
        failState && now - failState.windowStart < LOGIN_WINDOW_MS
          ? failState.count + 1
          : 1;
      failedAttemptsByUser.set(username, {
        count: nextCount,
        windowStart:
          failState && now - failState.windowStart < LOGIN_WINDOW_MS
            ? failState.windowStart
            : now,
      });
      return jsonReply(401, {
        ok: false,
        error: 'Username atau password salah.',
      });
    }

    failedAttemptsByUser.delete(username);
    return jsonReply(200, {
      ok: true,
      username,
      displayName: account.displayName,
      sessionToken: createSessionToken(username, account.displayName),
    });
  }

  if (reqPath.endsWith('/sheet/submit')) {
    const session = verifySessionToken(event.headers);
    if (!session) {
      return jsonReply(401, {
        ok: false,
        error:
          'Sesi login sales berakhir atau tidak valid. Silakan login ulang.',
      });
    }

    const incomingLeads = Array.isArray(body.leads) ? body.leads : [];
    if (incomingLeads.length === 0 || incomingLeads.length > 200) {
      return jsonReply(400, {
        ok: false,
        error: 'Data laporan yang dikirim tidak valid.',
      });
    }

    try {
      const scriptUrl = validateAppsScriptUrl(process.env.APPS_SCRIPT_URL);
      const sanitizedLeads = incomingLeads.map((item) => ({
        id: String(item?.id || '').slice(0, 80),
        salesName: String(item?.salesName || '').slice(0, 120),
        reportDate: String(item?.reportDate || '').slice(0, 20),
        prospectName: String(item?.prospectName || '').slice(0, 120),
        phoneNumber: String(item?.phoneNumber || '').slice(0, 30),
        source: String(item?.source || '').slice(0, 30),
        status: String(item?.status || '').slice(0, 30),
        surveyDate: String(item?.surveyDate || '').slice(0, 20),
        surveyDay: String(item?.surveyDay || '').slice(0, 20),
        surveyTime: String(item?.surveyTime || '').slice(0, 20),
        notes: String(item?.notes || '').slice(0, 1000),
        createdAt: String(item?.createdAt || new Date().toISOString()).slice(
          0,
          40
        ),
      }));

      const scriptResp = await fetch(scriptUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          sheetTabTitle: session.username,
          userSalesName: session.displayName,
          ownerEmail: 'el.property76@gmail.com',
          leads: sanitizedLeads,
        }),
      });

      const rawReply = await scriptResp.text();
      let scriptData = null;
      try {
        scriptData = JSON.parse(rawReply);
      } catch {
        scriptData = null;
      }

      if (!scriptData) {
        throw new Error(
          'Web App Google Apps Script tidak mengembalikan JSON. Pastikan deployment di el.property76@gmail.com diset ke "Execute as: Me" dan "Who has access: Anyone".'
        );
      }

      if (!scriptResp.ok || !scriptData.ok) {
        throw new Error(
          scriptData.error ||
            `Google Apps Script gagal memproses (${scriptResp.status}).`
        );
      }

      return jsonReply(200, {
        ok: true,
        spreadsheetUrl: scriptData.spreadsheetUrl || '',
        sheetName: scriptData.sheetName || session.username,
        insertedCount: scriptData.insertedCount ?? sanitizedLeads.length,
      });
    } catch (err) {
      return jsonReply(err?.statusCode || 502, {
        ok: false,
        error: err?.message || 'Gagal mengirim laporan ke Google Sheet.',
      });
    }
  }

  return jsonReply(404, { ok: false, error: 'Endpoint tidak ditemukan.' });
}
