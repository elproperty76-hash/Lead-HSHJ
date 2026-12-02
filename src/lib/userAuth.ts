import { LeadRecord } from '../types/lead';

// Strict in-memory session token (never persisted to localStorage or sessionStorage)
let inMemoryUserSessionToken: string | null = null;

export interface UserLoginResult {
  ok: boolean;
  username: string;
  displayName: string;
  sessionToken: string;
}

export interface SheetSubmitResult {
  ok: boolean;
  spreadsheetUrl: string;
  sheetName: string;
  insertedCount: number;
}

export function getUserSessionToken(): string | null {
  return inMemoryUserSessionToken;
}

export function clearUserSessionToken(): void {
  inMemoryUserSessionToken = null;
}

async function parseApiJson<T extends { ok?: boolean; error?: string }>(
  res: Response,
  fallbackError: string
): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const rawText = await res.text();

  let data: T | null = null;
  if (rawText.trim()) {
    try {
      data = JSON.parse(rawText) as T;
    } catch {
      data = null;
    }
  }

  if (!data) {
    const looksLikeHtml =
      contentType.includes('text/html') ||
      rawText.trimStart().startsWith('<!doctype') ||
      rawText.trimStart().startsWith('<html');

    if (looksLikeHtml) {
      throw new Error(
        'Server API (/api/*) tidak aktif pada hosting statis ini. Jalankan melalui server Node (npm start) atau deploy proyek beserta Netlify Functions.'
      );
    }

    throw new Error(`${fallbackError} (${res.status}).`);
  }

  if (!res.ok || !data.ok) {
    throw new Error(data.error || `${fallbackError} (${res.status}).`);
  }

  return data;
}

export async function loginWithUsernamePassword(
  username: string,
  password: string
): Promise<UserLoginResult> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username: username.trim(),
      password,
    }),
  });

  const data = await parseApiJson<UserLoginResult>(
    res,
    'Username atau password salah'
  );
  if (!data.sessionToken) {
    throw new Error('Token sesi tidak diterima dari server.');
  }

  inMemoryUserSessionToken = data.sessionToken;
  return data;
}

export async function submitLeadsToServerSheet(
  leads: LeadRecord[]
): Promise<SheetSubmitResult> {
  if (!inMemoryUserSessionToken) {
    throw new Error(
      'Sesi login sales berakhir. Silakan masuk kembali dengan username & password.'
    );
  }

  const orderedLeads = [...leads].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const res = await fetch('/api/sheet/submit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${inMemoryUserSessionToken}`,
    },
    body: JSON.stringify({ leads: orderedLeads }),
  });

  if (res.status === 401) {
    inMemoryUserSessionToken = null;
  }

  return parseApiJson<SheetSubmitResult>(
    res,
    'Gagal mengirim laporan ke Google Sheet'
  );
}
