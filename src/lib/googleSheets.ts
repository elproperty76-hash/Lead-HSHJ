import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  DEFAULT_SPREADSHEET_TITLE,
  formatIndonesianDate,
  LeadRecord,
  TARGET_OWNER_EMAIL,
} from '../types/lead';

export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Ensure persistence works even in restricted mobile webviews
setPersistence(auth, browserLocalPersistence).catch(() =>
  setPersistence(auth, inMemoryPersistence).catch(() => undefined)
);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({
  prompt: 'select_account',
});

// Strict in-memory token cache (never persisted to localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export function isKnownAuthorizedHost(): boolean {
  if (typeof window === 'undefined') return true;
  const { protocol, hostname } = window.location;
  if (protocol === 'file:') return false;
  return (
    hostname === `${firebaseConfig.projectId}.firebaseapp.com` ||
    hostname === `${firebaseConfig.projectId}.web.app` ||
    hostname.endsWith('.asia-southeast1.run.app') ||
    hostname.endsWith('.run.app')
  );
}

function matchesAuthorizedDomain(hostname: string, domain: string): boolean {
  const h = hostname.toLowerCase();
  const d = domain.toLowerCase();
  return h === d || h.endsWith(`.${d}`);
}

export async function checkIsHostAuthorized(): Promise<boolean> {
  if (typeof window === 'undefined') return true;
  const { protocol, hostname } = window.location;
  if (protocol === 'file:' || !hostname) return false;
  if (isKnownAuthorizedHost()) return true;

  try {
    const res = await fetch(
      `https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig?key=${encodeURIComponent(
        firebaseConfig.apiKey
      )}`
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { authorizedDomains?: string[] };
    const domains = Array.isArray(data.authorizedDomains)
      ? data.authorizedDomains
      : [];
    return domains.some((domain) => matchesAuthorizedDomain(hostname, domain));
  } catch {
    return false;
  }
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    throw new Error(
      'Sign in Google tidak bisa dijalankan dari file:// lokal. Upload folder dist ke hosting HTTPS dan daftarkan domain di Firebase Console.'
    );
  }

  try {
    isSigningIn = true;
    const result = await signInWithPopup(
      auth,
      provider,
      browserPopupRedirectResolver
    );
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Token akses Google tidak diterima. Silakan coba masuk kembali.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const rawMsg = err instanceof Error ? err.message : '';
    const host =
      typeof window !== 'undefined' ? window.location.hostname : '';

    if (
      code === 'auth/unauthorized-domain' ||
      code === 'auth/bad-request' ||
      rawMsg.toLowerCase().includes('requested action is invalid')
    ) {
      throw new Error(
        `Domain "${host}" belum diizinkan oleh Firebase Auth (${firebaseConfig.projectId}). Tambahkan "${host}" di Firebase Console -> Authentication -> Settings -> Authorized domains, atau gunakan browser biasa dengan cookie aktif.`
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'Popup login diblokir oleh browser HP Anda. Izinkan popup untuk situs ini lalu coba lagi.'
      );
    }
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      throw new Error('Login Google dibatalkan sebelum selesai.');
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const logoutGoogle = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

export function parseSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match?.[1]) {
    return match[1];
  }
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  firstSheetTitle: string;
  firstSheetId: number;
  sheets: SheetTabInfo[];
  activeSheetTitle: string;
  activeSheetId: number;
}

export function getUserSheetTitle(
  user?: {
    email?: string | null;
    displayName?: string | null;
    uid?: string;
  } | null
): string {
  const raw =
    user?.email?.trim().toLowerCase() ||
    user?.displayName?.trim() ||
    (user?.uid ? `Sales-${user.uid.slice(0, 8)}` : 'Lead Sales');
  const sanitized = raw.replace(/[[\]*?:/\\]/g, '_').trim();
  return (sanitized || 'Lead Sales').slice(0, 95);
}

function formatSheetRange(sheetTitle: string, range: string): string {
  const escaped = sheetTitle.replace(/'/g, "''");
  return `'${escaped}'!${range}`;
}

function buildSpreadsheetTabUrl(spreadsheetId: string, sheetId: number): string {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=${sheetId}`;
}

const SHEET_HEADERS = [
  'ID Laporan',
  'Tanggal Laporan',
  'Nama Sales',
  'Nama Prospek',
  'Nomor Telepon',
  'Sumber Lead',
  'Status Prospek',
  'Tanggal Survey',
  'Hari Survey',
  'Jam Survey',
  'Keterangan Tambahan',
  'Waktu Input',
];

async function googleApiFetch(
  url: string,
  accessToken: string,
  options: RequestInit = {}
) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (response.status === 401) {
    cachedAccessToken = null;
    throw new Error(
      'Sesi Google telah berakhir. Silakan Sign in with Google kembali.'
    );
  }

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    const apiMsg =
      errBody?.error?.message || `Permintaan Google API gagal (${response.status})`;
    throw new Error(apiMsg);
  }

  return response.json();
}

async function styleHeaderRow(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number
): Promise<void> {
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: SHEET_HEADERS.length,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.078, green: 0.325, blue: 0.235 },
                  textFormat: {
                    foregroundColor: { red: 1, green: 1, blue: 1 },
                    bold: true,
                    fontSize: 10,
                  },
                  horizontalAlignment: 'LEFT',
                  verticalAlignment: 'MIDDLE',
                },
              },
              fields:
                'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
            },
          },
        ],
      }),
    }
  );
}

async function ensureHeadersExist(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<void> {
  const existing = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(formatSheetRange(sheetTitle, 'A1:L1'))}`,
    accessToken
  );

  const firstRow = existing.values?.[0];
  if (!firstRow || firstRow.length === 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(
        formatSheetRange(sheetTitle, 'A1:L1')
      )}?valueInputOption=RAW`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({
          values: [SHEET_HEADERS],
        }),
      }
    );
  }
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const data = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );

  const sheets: SheetTabInfo[] = Array.isArray(data.sheets)
    ? data.sheets
        .map(
          (s: { properties?: { sheetId?: number; title?: string } }) => ({
            sheetId: s.properties?.sheetId ?? 0,
            title: s.properties?.title || '',
          })
        )
        .filter((s: SheetTabInfo) => Boolean(s.title))
    : [];

  const firstSheet = sheets[0];
  if (!firstSheet) {
    throw new Error('Spreadsheet tidak memiliki tab sheet yang valid.');
  }

  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    title: data.properties?.title || DEFAULT_SPREADSHEET_TITLE,
    firstSheetTitle: firstSheet.title,
    firstSheetId: firstSheet.sheetId,
    sheets,
    activeSheetTitle: firstSheet.title,
    activeSheetId: firstSheet.sheetId,
  };
}

export async function ensureUserSheetTab(
  accessToken: string,
  metadata: SpreadsheetMetadata,
  targetSheetTitle: string
): Promise<SpreadsheetMetadata> {
  const normalizedTarget = targetSheetTitle.trim().toLowerCase();
  const existingTab = metadata.sheets.find(
    (s) => s.title.trim().toLowerCase() === normalizedTarget
  );

  if (existingTab) {
    await ensureHeadersExist(
      accessToken,
      metadata.spreadsheetId,
      existingTab.title
    );
    return {
      ...metadata,
      activeSheetTitle: existingTab.title,
      activeSheetId: existingTab.sheetId,
      spreadsheetUrl: buildSpreadsheetTabUrl(
        metadata.spreadsheetId,
        existingTab.sheetId
      ),
    };
  }

  const batchResult = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      metadata.spreadsheetId
    )}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            addSheet: {
              properties: {
                title: targetSheetTitle,
                gridProperties: {
                  frozenRowCount: 1,
                },
              },
            },
          },
        ],
      }),
    }
  );

  const addedProps = batchResult?.replies?.[0]?.addSheet?.properties;
  const newSheetId: number = addedProps?.sheetId ?? 0;
  const newSheetTitle: string = addedProps?.title || targetSheetTitle;

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      metadata.spreadsheetId
    )}/values/${encodeURIComponent(
      formatSheetRange(newSheetTitle, 'A1:L1')
    )}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [SHEET_HEADERS],
      }),
    }
  );

  await styleHeaderRow(accessToken, metadata.spreadsheetId, newSheetId);

  return {
    ...metadata,
    sheets: [...metadata.sheets, { sheetId: newSheetId, title: newSheetTitle }],
    activeSheetTitle: newSheetTitle,
    activeSheetId: newSheetId,
    spreadsheetUrl: buildSpreadsheetTabUrl(
      metadata.spreadsheetId,
      newSheetId
    ),
  };
}

export async function findExistingHarmoniaSpreadsheet(
  accessToken: string
): Promise<SpreadsheetMetadata | null> {
  const escapedTitle = DEFAULT_SPREADSHEET_TITLE.replace(/'/g, "\\'");
  const query = `mimeType='application/vnd.google-apps.spreadsheet' and name='${escapedTitle}' and trashed=false`;
  const data = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      query
    )}&fields=files(id,name,webViewLink)&orderBy=createdTime asc&pageSize=1`,
    accessToken
  );

  const file = data.files?.[0];
  if (!file?.id) return null;

  return getSpreadsheetMetadata(accessToken, file.id);
}

export async function createHarmoniaSpreadsheet(
  accessToken: string,
  currentUserEmail?: string | null,
  initialSheetTitle?: string
): Promise<{
  metadata: SpreadsheetMetadata;
  sharedWithOwner: boolean;
}> {
  const targetTitle =
    initialSheetTitle?.trim() ||
    (currentUserEmail ? getUserSheetTitle({ email: currentUserEmail }) : 'Lead Sales');

  const created = await googleApiFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: {
          title: DEFAULT_SPREADSHEET_TITLE,
          locale: 'id_ID',
        },
        sheets: [
          {
            properties: {
              title: targetTitle,
              gridProperties: {
                frozenRowCount: 1,
              },
            },
          },
        ],
      }),
    }
  );

  const spreadsheetId: string = created.spreadsheetId;
  const firstSheetTitle: string =
    created.sheets?.[0]?.properties?.title || targetTitle;
  const firstSheetId: number = created.sheets?.[0]?.properties?.sheetId ?? 0;

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(
      formatSheetRange(firstSheetTitle, 'A1:L1')
    )}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [SHEET_HEADERS],
      }),
    }
  );

  await styleHeaderRow(accessToken, spreadsheetId, firstSheetId);

  let sharedWithOwner =
    currentUserEmail?.toLowerCase() === TARGET_OWNER_EMAIL.toLowerCase();

  if (!sharedWithOwner) {
    try {
      await googleApiFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          spreadsheetId
        )}/permissions?sendNotificationEmail=false`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            role: 'writer',
            type: 'user',
            emailAddress: TARGET_OWNER_EMAIL,
          }),
        }
      );
      sharedWithOwner = true;
    } catch {
      sharedWithOwner = false;
    }
  }

  return {
    metadata: {
      spreadsheetId,
      spreadsheetUrl: buildSpreadsheetTabUrl(spreadsheetId, firstSheetId),
      title: created.properties?.title || DEFAULT_SPREADSHEET_TITLE,
      firstSheetTitle,
      firstSheetId,
      sheets: [{ sheetId: firstSheetId, title: firstSheetTitle }],
      activeSheetTitle: firstSheetTitle,
      activeSheetId: firstSheetId,
    },
    sharedWithOwner,
  };
}

function leadToSheetRow(lead: LeadRecord): string[] {
  return [
    lead.id,
    formatIndonesianDate(lead.reportDate),
    lead.salesName,
    lead.prospectName,
    `'${lead.phoneNumber}`,
    lead.source,
    lead.status,
    lead.surveyDate ? formatIndonesianDate(lead.surveyDate) : '-',
    lead.surveyDay || '-',
    lead.surveyTime || '-',
    lead.notes || '-',
    new Date(lead.createdAt).toLocaleString('id-ID'),
  ];
}

export async function appendLeadsToSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  leads: LeadRecord[],
  targetSheetTitle?: string
): Promise<{
  metadata: SpreadsheetMetadata;
  updatedRows: number;
}> {
  const baseMetadata = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  const sheetTitleToUse = targetSheetTitle?.trim() || baseMetadata.firstSheetTitle;
  const metadata = await ensureUserSheetTab(
    accessToken,
    baseMetadata,
    sheetTitleToUse
  );

  // Ensure rows are appended sequentially in chronological input order
  const orderedLeads = [...leads].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  const rows = orderedLeads.map(leadToSheetRow);

  const result = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(
      formatSheetRange(metadata.activeSheetTitle, 'A:L')
    )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: rows,
      }),
    }
  );

  return {
    metadata,
    updatedRows: result.updates?.updatedRows ?? orderedLeads.length,
  };
}
