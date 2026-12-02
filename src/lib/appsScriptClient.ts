import { LeadRecord } from '../types/lead';

const APPS_SCRIPT_URL =
  (import.meta.env.VITE_APPS_SCRIPT_URL as string | undefined)?.trim() || '';

export interface AppsScriptSubmitResponse {
  ok: boolean;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  sheetName?: string;
  insertedCount?: number;
  error?: string;
}

export function isAppsScriptConfigured(): boolean {
  return Boolean(APPS_SCRIPT_URL);
}

export async function submitLeadsViaAppsScript(
  leads: LeadRecord[],
  sheetTabTitle: string,
  userEmail?: string | null
): Promise<AppsScriptSubmitResponse> {
  if (!APPS_SCRIPT_URL) {
    throw new Error('VITE_APPS_SCRIPT_URL belum dikonfigurasi.');
  }

  const orderedLeads = [...leads].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  // Use text/plain to avoid unnecessary CORS preflight on Google Apps Script Web Apps
  const response = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      sheetTabTitle,
      userEmail: userEmail || '',
      leads: orderedLeads,
    }),
  });

  if (!response.ok) {
    throw new Error(`Apps Script gagal merespons (${response.status}).`);
  }

  const result = (await response.json()) as AppsScriptSubmitResponse;
  if (!result.ok) {
    throw new Error(result.error || 'Gagal menyimpan data via Google Apps Script.');
  }

  return result;
}
