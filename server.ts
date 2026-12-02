import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { Request, Response } from 'express';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Session signing key from env with secure runtime random fallback
const SIGNING_SECRET =
  process.env.AUTH_SESSION_SECRET?.trim() ||
  crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const LOGIN_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const LOGIN_MAX_FAILURES = 10;

interface AccountEntry {
  displayName: string;
  passwordHash: string; // format: saltHex:scryptHex
}

const DEFAULT_ACCOUNTS: Record<string, AccountEntry> = {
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

function getConfiguredAccounts(): Record<string, AccountEntry> {
  const rawJson = process.env.SALES_ACCOUNTS_JSON?.trim();
  if (!rawJson) return DEFAULT_ACCOUNTS;
  try {
    const parsed = JSON.parse(rawJson) as Record<
      string,
      { displayName?: string; passwordHash?: string }
    >;
    const merged: Record<string, AccountEntry> = { ...DEFAULT_ACCOUNTS };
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

const failedAttemptsByUser = new Map<
  string,
  { count: number; windowStart: number }
>();

function verifyScryptPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex) return false;

  const derived = crypto.scryptSync(password, saltHex, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function signPayload(payloadBase64: string): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(payloadBase64)
    .digest('base64url');
}

interface SessionPayload {
  username: string;
  displayName: string;
  exp: number;
}

function createSessionToken(username: string, displayName: string): string {
  const payload: SessionPayload = {
    username,
    displayName,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  return `${encoded}.${signPayload(encoded)}`;
}

function verifySessionToken(req: Request): SessionPayload | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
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
    ) as SessionPayload;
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

function validateAppsScriptUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim() || '';
  if (!trimmed) {
    const err = new Error(
      'Koneksi target Google Sheet (APPS_SCRIPT_URL) belum dikonfigurasi di server. Deploy google-apps-script/Code.gs dari akun el.property76@gmail.com lalu isi APPS_SCRIPT_URL di Secrets / environment server.'
    );
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format APPS_SCRIPT_URL tidak valid.');
  }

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/auth/login', (req: Request, res: Response): void => {
    const rawUsername =
      typeof req.body?.username === 'string' ? req.body.username : '';
    const rawPassword =
      typeof req.body?.password === 'string' ? req.body.password : '';

    const username = rawUsername.trim().toLowerCase();
    if (!username || !rawPassword) {
      res.status(400).json({
        ok: false,
        error: 'Username dan password wajib diisi.',
      });
      return;
    }

    const now = Date.now();
    const failState = failedAttemptsByUser.get(username);
    if (
      failState &&
      now - failState.windowStart < LOGIN_WINDOW_MS &&
      failState.count >= LOGIN_MAX_FAILURES
    ) {
      res.status(429).json({
        ok: false,
        error:
          'Terlalu banyak percobaan login gagal. Coba lagi beberapa menit lagi.',
      });
      return;
    }

    const accounts = getConfiguredAccounts();
    const account = Object.prototype.hasOwnProperty.call(accounts, username)
      ? accounts[username]
      : undefined;

    const isValid = Boolean(
      account && verifyScryptPassword(rawPassword, account.passwordHash)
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
      res.status(401).json({
        ok: false,
        error: 'Username atau password salah.',
      });
      return;
    }

    failedAttemptsByUser.delete(username);
    const sessionToken = createSessionToken(username, account.displayName);

    res.json({
      ok: true,
      username,
      displayName: account.displayName,
      sessionToken,
    });
  });

  app.post(
    '/api/sheet/submit',
    async (req: Request, res: Response): Promise<void> => {
      const session = verifySessionToken(req);
      if (!session) {
        res.status(401).json({
          ok: false,
          error: 'Sesi login sales berakhir atau tidak valid. Silakan login ulang.',
        });
        return;
      }

      const incomingLeads = Array.isArray(req.body?.leads)
        ? req.body.leads
        : [];
      if (incomingLeads.length === 0 || incomingLeads.length > 200) {
        res.status(400).json({
          ok: false,
          error: 'Data laporan yang dikirim tidak valid.',
        });
        return;
      }

      try {
        const scriptUrl = validateAppsScriptUrl(process.env.APPS_SCRIPT_URL);
        const sanitizedLeads = incomingLeads.map(
          (item: Record<string, unknown>) => ({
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
          })
        );

        const scriptResp = await fetch(scriptUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: {
            'Content-Type': 'text/plain;charset=utf-8',
          },
          body: JSON.stringify({
            sheetTabTitle: session.username,
            userSalesName: session.displayName,
            ownerEmail: 'el.property76@gmail.com',
            leads: sanitizedLeads,
          }),
        });

        const rawReply = await scriptResp.text();
        let scriptData: {
          ok?: boolean;
          spreadsheetUrl?: string;
          sheetName?: string;
          insertedCount?: number;
          error?: string;
        } | null = null;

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

        res.json({
          ok: true,
          spreadsheetUrl: scriptData.spreadsheetUrl || '',
          sheetName: scriptData.sheetName || session.username,
          insertedCount:
            scriptData.insertedCount ?? sanitizedLeads.length,
        });
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' &&
          err !== null &&
          'statusCode' in err &&
          typeof (err as { statusCode?: unknown }).statusCode === 'number'
            ? (err as { statusCode: number }).statusCode
            : 502;
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal mengirim laporan ke Google Sheet.';
        res.status(statusCode).json({ ok: false, error: message });
      }
    }
  );

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build dist/index.html tidak ditemukan.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
