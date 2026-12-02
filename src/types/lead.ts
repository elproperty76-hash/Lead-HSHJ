export type LeadSource = 'Form' | 'CTWA' | 'Mandiri';

export type LeadStatus = 'Cold' | 'Warm' | 'Hot' | 'Spam';

export type SyncState = 'local' | 'synced';

export interface LeadRecord {
  id: string;
  ownerUid?: string;
  ownerPhone?: string;
  ownerEmail?: string;
  salesName: string;
  reportDate: string; // YYYY-MM-DD
  prospectName: string;
  phoneNumber: string;
  source: LeadSource;
  status: LeadStatus;
  surveyDate: string; // YYYY-MM-DD or ''
  surveyDay: string; // Senin..Minggu or ''
  surveyTime: string; // HH:mm or ''
  notes: string;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
  syncState: SyncState;
  syncedAt?: string;
  sheetUrl?: string;
}

export interface LeadFormValues {
  salesName: string;
  reportDate: string;
  prospectName: string;
  phoneNumber: string;
  source: LeadSource;
  status: LeadStatus;
  surveyDate: string;
  surveyDay: string;
  surveyTime: string;
  notes: string;
}

export const TARGET_OWNER_EMAIL = 'el.property76@gmail.com';
export const DEFAULT_SPREADSHEET_TITLE =
  'Harmonia Student House — Laporan Lead Sales';

export const LEAD_SOURCES: LeadSource[] = ['Form', 'CTWA', 'Mandiri'];

export const LEAD_STATUSES: LeadStatus[] = ['Cold', 'Warm', 'Hot', 'Spam'];

export const INDONESIAN_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const SURVEY_TIME_PRESETS = ['09:00', '11:00', '13:00', '15:00', '17:00'];

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getIndonesianDayFromDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const [year, month, day] = parts;
  const dateObj = new Date(year, month - 1, day);
  if (Number.isNaN(dateObj.getTime())) return '';
  return INDONESIAN_DAYS[dateObj.getDay()] ?? '';
}

export function formatIndonesianDate(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

export function formatIndonesianDateLong(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [year, month, day] = parts;
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  return `${day} ${months[month - 1] ?? month} ${year}`;
}

export function normalizePhoneNumber(raw: string): string {
  return raw.replace(/[^\d+]/g, '');
}

export function formatWhatsAppUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `https://wa.me/62${digits.slice(1)}`;
  }
  if (digits.startsWith('62')) {
    return `https://wa.me/${digits}`;
  }
  return `https://wa.me/${digits}`;
}

export function createInitialFormValues(lastSalesName = ''): LeadFormValues {
  const today = getTodayIsoDate();
  return {
    salesName: lastSalesName,
    reportDate: today,
    prospectName: '',
    phoneNumber: '',
    source: 'CTWA',
    status: 'Warm',
    surveyDate: '',
    surveyDay: '',
    surveyTime: '',
    notes: '',
  };
}
