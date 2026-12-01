import React, { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  LogOut,
  RotateCcw,
  Send,
  ShieldAlert,
  Snowflake,
  Sun,
  UserCheck,
} from 'lucide-react';
import {
  DEFAULT_SPREADSHEET_TITLE,
  formatIndonesianDate,
  getIndonesianDayFromDate,
  getTodayIsoDate,
  INDONESIAN_DAYS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LeadFormValues,
  LeadStatus,
  normalizePhoneNumber,
  SURVEY_TIME_PRESETS,
} from '../types/lead';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  checkIsHostAuthorized,
  FIREBASE_PROJECT_ID,
  isKnownAuthorizedHost,
} from '../lib/googleSheets';

interface LeadFormProps {
  values: LeadFormValues;
  onChange: (next: LeadFormValues) => void;
  onSaveLocal: () => void;
  onSubmitToSheet: () => void;
  isEditing: boolean;
  onCancelEdit: () => void;
  onReset: () => void;
  recentSalesNames: string[];
  isSubmittingSheet: boolean;
  needsAuth: boolean;
  isLoggingIn: boolean;
  onGoogleLogin: () => void;
  onGoogleLogout: () => void;
  connectedEmail: string | null;
  sheetUrl: string | null;
  sheetError: string | null;
}

const STATUS_META: Record<
  LeadStatus,
  {
    icon: React.FC<{ className?: string }>;
    activeClass: string;
    desc: string;
  }
> = {
  Cold: {
    icon: Snowflake,
    activeClass: 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1E40AF]',
    desc: 'Baru tanya',
  },
  Warm: {
    icon: Sun,
    activeClass: 'bg-[#FFFBEB] border-[#B47B2B] text-[#92400E]',
    desc: 'Tertarik',
  },
  Hot: {
    icon: Flame,
    activeClass: 'bg-[#FEF2F2] border-[#B42318] text-[#991B1B]',
    desc: 'Siap survey',
  },
  Spam: {
    icon: ShieldAlert,
    activeClass: 'bg-[#F3F4F6] border-[#4B5563] text-[#374151]',
    desc: 'Tidak valid',
  },
};

export const LeadForm: React.FC<LeadFormProps> = ({
  values,
  onChange,
  onSaveLocal,
  onSubmitToSheet,
  isEditing,
  onCancelEdit,
  onReset,
  recentSalesNames,
  isSubmittingSheet,
  needsAuth,
  isLoggingIn,
  onGoogleLogin,
  onGoogleLogout,
  connectedEmail,
  sheetUrl,
  sheetError,
}) => {
  const [errors, setErrors] = useState<
    Partial<Record<keyof LeadFormValues, string>>
  >({});
  const [hostAuthorized, setHostAuthorized] = useState<boolean>(() =>
    isKnownAuthorizedHost()
  );

  useEffect(() => {
    setErrors({});
  }, [isEditing]);

  useEffect(() => {
    let active = true;
    checkIsHostAuthorized().then((authorized) => {
      if (active) setHostAuthorized(authorized);
    });
    return () => {
      active = false;
    };
  }, []);

  const updateField = <K extends keyof LeadFormValues>(
    field: K,
    val: LeadFormValues[K]
  ) => {
    const next = { ...values, [field]: val };
    if (field === 'surveyDate') {
      next.surveyDay = getIndonesianDayFromDate(String(val));
    }
    onChange(next);
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const validate = (): boolean => {
    const nextErrors: Partial<Record<keyof LeadFormValues, string>> = {};
    if (!values.salesName.trim()) {
      nextErrors.salesName = 'Nama sales wajib diisi.';
    }
    if (!values.reportDate) {
      nextErrors.reportDate = 'Tanggal laporan wajib diisi.';
    }
    if (!values.prospectName.trim()) {
      nextErrors.prospectName = 'Nama prospek wajib diisi.';
    }
    const cleanPhone = normalizePhoneNumber(values.phoneNumber);
    if (!cleanPhone || cleanPhone.replace(/\D/g, '').length < 9) {
      nextErrors.phoneNumber =
        'Masukkan nomor telepon / WhatsApp yang valid (min. 9 digit).';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSaveClick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    onSaveLocal();
  };

  const handleSubmitSheetClick = () => {
    if (!validate()) return;
    onSubmitToSheet();
  };

  const setQuickSurveyDate = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(d.getDate()).padStart(2, '0')}`;
    onChange({
      ...values,
      surveyDate: iso,
      surveyDay: getIndonesianDayFromDate(iso),
    });
  };

  return (
    <section
      id="form-laporan"
      className="bg-white rounded-2xl border border-[#E2E6E3] p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E2E6E3]">
        <div>
          <p className="text-xs font-medium text-[#526058]">
            {isEditing ? 'Mode Perbarui Data' : 'Formulir Harian Sales'}
          </p>
          <h2 className="text-xl font-bold text-[#131C18] tracking-tight mt-0.5">
            {isEditing ? 'Edit Laporan Prospek' : 'Input Laporan Lead Sales'}
          </h2>
        </div>

        {isEditing ? (
          <button
            type="button"
            onClick={onCancelEdit}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D4DBD6] text-xs font-semibold text-[#131C18] hover:bg-[#F7F8F7] transition-colors whitespace-nowrap shrink-0"
          >
            Batal Edit
          </button>
        ) : (
          <button
            type="button"
            onClick={onReset}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl text-xs font-medium text-[#526058] hover:text-[#131C18] hover:bg-[#F7F8F7] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            title="Kosongkan form"
          >
            <RotateCcw className="w-4 h-4" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        )}
      </div>

      {/* Integrated Google Sign-In bar right inside Input Laporan Sales */}
      <div className="mt-4 rounded-xl bg-[#F7F8F7] border border-[#E2E6E3] p-3.5 sm:p-4 space-y-3">
        {sheetError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]"
          >
            {sheetError}
          </div>
        )}

        {needsAuth ? (
          <div className="space-y-3">
            <div>
              <p className="text-xs font-bold text-[#131C18]">
                Hubungkan Akun Google Sebelum Submit
              </p>
              <p className="text-xs text-[#526058] mt-0.5 leading-relaxed">
                Masuk dengan Google agar saat klik <strong>Submit</strong>, data
                langsung tersimpan otomatis ke file{' '}
                <span className="font-medium text-[#131C18]">
                  {DEFAULT_SPREADSHEET_TITLE}
                </span>
                .
              </p>
            </div>
            {!hostAuthorized && typeof window !== 'undefined' && (
              <div className="text-[11px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2 leading-relaxed space-y-1">
                <p>
                  Domain aktif{' '}
                  <span className="font-mono font-semibold">
                    {window.location.hostname || 'file lokal'}
                  </span>{' '}
                  belum terdaftar di{' '}
                  <strong>
                    Firebase Console ({FIREBASE_PROJECT_ID}) &rarr;
                    Authentication &rarr; Settings &rarr; Authorized domains
                  </strong>
                  .
                </p>
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline text-[#92400E] hover:text-[#78350F]"
                >
                  <span>Buka Pengaturan Authorized Domains</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
            <GoogleSignInButton
              onClick={onGoogleLogin}
              isLoading={isLoggingIn}
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#14533C]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Siap Simpan Otomatis ke Google Sheet</span>
              </div>
              {connectedEmail && (
                <p className="text-xs text-[#526058] truncate mt-0.5">
                  Akun aktif: {connectedEmail}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {sheetUrl && (
                <a
                  href={sheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3 rounded-xl bg-[#14533C]/10 text-[#14533C] text-xs font-semibold hover:bg-[#14533C]/15 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Buka Sheet</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={onGoogleLogout}
                className="min-h-[40px] px-3 rounded-xl border border-[#D4DBD6] bg-white text-xs font-medium text-[#526058] hover:text-[#131C18] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleSaveClick} className="mt-5 space-y-6" noValidate>
        {/* 1. Identitas Sales & Tanggal/Bulan/Tahun */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#131C18]">
              01. Data Sales & Tanggal Laporan
            </h3>
            <span className="text-xs font-mono text-[#526058] tabular-nums">
              {formatIndonesianDate(values.reportDate)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="sales-name"
                className="block text-xs font-semibold text-[#131C18] mb-1.5"
              >
                Nama Sales <span className="text-[#B42318]">*</span>
              </label>
              <input
                id="sales-name"
                type="text"
                autoComplete="name"
                value={values.salesName}
                onChange={(e) => updateField('salesName', e.target.value)}
                placeholder="Nama lengkap sales"
                className={`w-full min-h-[48px] px-3.5 rounded-xl border text-base sm:text-sm text-[#131C18] placeholder:text-[#8A968E] focus:outline-none focus:ring-2 transition-colors ${
                  errors.salesName
                    ? 'border-[#B42318] focus:ring-[#B42318]/15'
                    : 'border-[#D4DBD6] focus:border-[#14533C] focus:ring-[#14533C]/15'
                }`}
              />
              {errors.salesName && (
                <p className="text-xs text-[#B42318] mt-1">{errors.salesName}</p>
              )}
              {recentSalesNames.length > 0 && !values.salesName && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {recentSalesNames.slice(0, 3).map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => updateField('salesName', name)}
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#F1F4F2] text-xs font-medium text-[#131C18] hover:bg-[#E2E6E3] transition-colors inline-flex items-center gap-1"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-[#14533C]" />
                      <span>{name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="report-date"
                className="block text-xs font-semibold text-[#131C18] mb-1.5"
              >
                Tanggal / Bulan / Tahun{' '}
                <span className="text-[#B42318]">*</span>
              </label>
              <input
                id="report-date"
                type="date"
                value={values.reportDate}
                onChange={(e) => updateField('reportDate', e.target.value)}
                className={`w-full min-h-[48px] px-3.5 rounded-xl border text-base sm:text-sm font-mono tabular-nums text-[#131C18] focus:outline-none focus:ring-2 transition-colors ${
                  errors.reportDate
                    ? 'border-[#B42318] focus:ring-[#B42318]/15'
                    : 'border-[#D4DBD6] focus:border-[#14533C] focus:ring-[#14533C]/15'
                }`}
              />
              {errors.reportDate && (
                <p className="text-xs text-[#B42318] mt-1">
                  {errors.reportDate}
                </p>
              )}
            </div>
          </div>
        </div>

        <hr className="border-[#E2E6E3]" />

        {/* 2. Input Data Prospek */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-[#131C18]">02. Data Prospek</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="prospect-name"
                className="block text-xs font-semibold text-[#131C18] mb-1.5"
              >
                a. Nama Prospek <span className="text-[#B42318]">*</span>
              </label>
              <input
                id="prospect-name"
                type="text"
                value={values.prospectName}
                onChange={(e) => updateField('prospectName', e.target.value)}
                placeholder="Contoh: Nabila Azzahra"
                className={`w-full min-h-[48px] px-3.5 rounded-xl border text-base sm:text-sm text-[#131C18] placeholder:text-[#8A968E] focus:outline-none focus:ring-2 transition-colors ${
                  errors.prospectName
                    ? 'border-[#B42318] focus:ring-[#B42318]/15'
                    : 'border-[#D4DBD6] focus:border-[#14533C] focus:ring-[#14533C]/15'
                }`}
              />
              {errors.prospectName && (
                <p className="text-xs text-[#B42318] mt-1">
                  {errors.prospectName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="prospect-phone"
                className="block text-xs font-semibold text-[#131C18] mb-1.5"
              >
                b. Nomor Telepon / WhatsApp{' '}
                <span className="text-[#B42318]">*</span>
              </label>
              <input
                id="prospect-phone"
                type="tel"
                inputMode="tel"
                value={values.phoneNumber}
                onChange={(e) => updateField('phoneNumber', e.target.value)}
                placeholder="0812xxxxxxxx"
                className={`w-full min-h-[48px] px-3.5 rounded-xl border text-base sm:text-sm font-mono tabular-nums text-[#131C18] placeholder:text-[#8A968E] focus:outline-none focus:ring-2 transition-colors ${
                  errors.phoneNumber
                    ? 'border-[#B42318] focus:ring-[#B42318]/15'
                    : 'border-[#D4DBD6] focus:border-[#14533C] focus:ring-[#14533C]/15'
                }`}
              />
              {errors.phoneNumber && (
                <p className="text-xs text-[#B42318] mt-1">
                  {errors.phoneNumber}
                </p>
              )}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#131C18] mb-2">
              c. Sumber Prospek
            </span>
            <div
              className="grid grid-cols-3 gap-2.5"
              role="radiogroup"
              aria-label="Sumber prospek"
            >
              {LEAD_SOURCES.map((source) => {
                const active = values.source === source;
                return (
                  <button
                    key={source}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => updateField('source', source)}
                    className={`min-h-[48px] px-3 py-2 rounded-xl border text-center transition-all active:scale-[0.98] flex items-center justify-center ${
                      active
                        ? 'bg-[#14533C] border-[#14533C] text-white'
                        : 'bg-[#F7F8F7] border-[#E2E6E3] text-[#131C18] hover:border-[#C5CEC8]'
                    }`}
                  >
                    <span className="text-sm font-bold leading-tight whitespace-nowrap">
                      {source}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <hr className="border-[#E2E6E3]" />

        {/* 3. Status Prospek */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-[#131C18]">
            03. Status Prospek
          </h3>
          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
            role="radiogroup"
            aria-label="Status prospek"
          >
            {LEAD_STATUSES.map((status) => {
              const meta = STATUS_META[status];
              const Icon = meta.icon;
              const active = values.status === status;
              return (
                <button
                  key={status}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => updateField('status', status)}
                  className={`min-h-[52px] px-3 py-2 rounded-xl border text-left transition-all active:scale-[0.98] flex items-center gap-2.5 ${
                    active
                      ? `${meta.activeClass} ring-1 ring-current/20`
                      : 'bg-white border-[#D4DBD6] text-[#131C18] hover:bg-[#F7F8F7]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-sm font-bold leading-tight">
                      {status}
                    </span>
                    <span className="block text-[11px] opacity-80 truncate">
                      {meta.desc}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <hr className="border-[#E2E6E3]" />

        {/* 4. Survey Tanggal, Hari, Jam */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#131C18]">
              04. Jadwal Survey Lokasi
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuickSurveyDate(0)}
                className="min-h-[36px] px-2.5 rounded-lg bg-[#F1F4F2] text-xs font-medium text-[#131C18] hover:bg-[#E2E6E3] transition-colors whitespace-nowrap"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => setQuickSurveyDate(1)}
                className="min-h-[36px] px-2.5 rounded-lg bg-[#F1F4F2] text-xs font-medium text-[#131C18] hover:bg-[#E2E6E3] transition-colors whitespace-nowrap"
              >
                Besok
              </button>
              {values.surveyDate && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...values,
                      surveyDate: '',
                      surveyDay: '',
                      surveyTime: '',
                    })
                  }
                  className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#526058] hover:text-[#131C18] transition-colors whitespace-nowrap"
                >
                  Hapus
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label
                htmlFor="survey-date"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#131C18] mb-1.5"
              >
                <Calendar className="w-3.5 h-3.5 text-[#526058]" />
                <span>Tanggal Survey</span>
              </label>
              <input
                id="survey-date"
                type="date"
                min={getTodayIsoDate()}
                value={values.surveyDate}
                onChange={(e) => updateField('surveyDate', e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DBD6] text-base sm:text-sm font-mono tabular-nums text-[#131C18] focus:outline-none focus:border-[#14533C] focus:ring-2 focus:ring-[#14533C]/15"
              />
            </div>

            <div>
              <label
                htmlFor="survey-day"
                className="block text-xs font-semibold text-[#131C18] mb-1.5"
              >
                Hari Survey
              </label>
              <select
                id="survey-day"
                value={values.surveyDay}
                onChange={(e) => updateField('surveyDay', e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DBD6] bg-white text-base sm:text-sm text-[#131C18] focus:outline-none focus:border-[#14533C] focus:ring-2 focus:ring-[#14533C]/15"
              >
                <option value="">Pilih hari</option>
                {INDONESIAN_DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="survey-time"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#131C18] mb-1.5"
              >
                <Clock className="w-3.5 h-3.5 text-[#526058]" />
                <span>Jam Survey</span>
              </label>
              <input
                id="survey-time"
                type="time"
                value={values.surveyTime}
                onChange={(e) => updateField('surveyTime', e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DBD6] text-base sm:text-sm font-mono tabular-nums text-[#131C18] focus:outline-none focus:border-[#14533C] focus:ring-2 focus:ring-[#14533C]/15"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#526058]">Jam cepat:</span>
            {SURVEY_TIME_PRESETS.map((preset) => {
              const selected = values.surveyTime === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updateField('surveyTime', preset)}
                  className={`min-h-[36px] px-3 rounded-lg font-mono text-xs tabular-nums transition-colors ${
                    selected
                      ? 'bg-[#14533C] text-white font-semibold'
                      : 'bg-[#F1F4F2] text-[#131C18] hover:bg-[#E2E6E3]'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        <hr className="border-[#E2E6E3]" />

        {/* 5. Keterangan Tambahan */}
        <div>
          <label
            htmlFor="additional-notes"
            className="block text-sm font-bold text-[#131C18] mb-2"
          >
            05. Keterangan Tambahan
          </label>
          <textarea
            id="additional-notes"
            rows={3}
            value={values.notes}
            onChange={(e) => updateField('notes', e.target.value)}
            placeholder="Tulis tipe kamar yang diminati, kampus (UNPAD/ITB/IPDN), budget, atau catatan follow-up..."
            className="w-full p-3.5 rounded-xl border border-[#D4DBD6] text-base sm:text-sm text-[#131C18] placeholder:text-[#8A968E] focus:outline-none focus:border-[#14533C] focus:ring-2 focus:ring-[#14533C]/15 resize-y"
          />
        </div>

        {/* 6. Pilihan Simpan & Submit Otomatis ke Google Sheet */}
        <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="submit"
            className="min-h-[50px] px-5 rounded-xl border border-[#14533C] bg-white text-[#14533C] text-sm font-bold hover:bg-[#14533C]/5 active:scale-[0.99] transition-all flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <BookmarkCheck className="w-4 h-4 shrink-0" />
            <span>{isEditing ? 'Simpan Perubahan' : 'Simpan Laporan'}</span>
          </button>

          <button
            type="button"
            onClick={handleSubmitSheetClick}
            disabled={isSubmittingSheet}
            className="min-h-[50px] px-5 rounded-xl bg-[#14533C] text-white text-sm font-bold hover:bg-[#0F3F2D] active:scale-[0.99] transition-all flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
          >
            <Send className="w-4 h-4 shrink-0" />
            <span>Submit ke Google Sheet</span>
          </button>
        </div>
      </form>
    </section>
  );
};
