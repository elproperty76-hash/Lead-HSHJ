import React from 'react';
import { FileSpreadsheet, Loader2, X } from 'lucide-react';
import {
  formatIndonesianDate,
  LeadRecord,
} from '../types/lead';

interface ConfirmSheetModalProps {
  isOpen: boolean;
  leadsToSubmit: LeadRecord[];
  spreadsheetTitle: string;
  sheetTabTitle: string;
  isSubmitting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmSheetModal: React.FC<ConfirmSheetModalProps> = ({
  isOpen,
  leadsToSubmit,
  spreadsheetTitle,
  sheetTabTitle,
  isSubmitting,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen || leadsToSubmit.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-sheet-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E6E3] shadow-xl overflow-hidden transition-transform duration-200">
        {/* Mobile sheet drag handle */}
        <div className="sm:hidden pt-3 pb-1">
          <div className="w-10 h-1.5 bg-[#D4DBD6] rounded-full mx-auto" />
        </div>

        <div className="px-5 pt-4 pb-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#14533C]/10 text-[#14533C] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3
                  id="confirm-sheet-title"
                  className="text-base font-bold text-[#131C18]"
                >
                  Konfirmasi Kirim ke Google Sheet
                </h3>
                <p className="text-xs text-[#526058] mt-0.5">
                  Harmonia Student House Jatinangor
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center text-[#526058] hover:text-[#131C18] rounded-xl transition-colors"
              aria-label="Tutup dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-4 py-3 border-y border-[#E2E6E3] space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2 text-xs text-[#526058]">
              <span>Nama File</span>
              <span className="font-medium text-[#131C18] truncate max-w-[230px]">
                {spreadsheetTitle}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-[#526058]">
              <span>Nama Sheet</span>
              <span className="font-mono font-medium text-[#14533C] truncate max-w-[230px]">
                {sheetTabTitle}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-[#526058]">
              <span>Jumlah Data</span>
              <span className="font-mono font-semibold text-[#131C18] tabular-nums">
                {leadsToSubmit.length} prospek baru
              </span>
            </div>
          </div>

          <div className="mt-3 max-h-48 overflow-y-auto divide-y divide-[#E2E6E3]">
            {leadsToSubmit.map((lead, idx) => (
              <div key={lead.id} className="py-2.5 flex items-start gap-2.5">
                <span className="font-mono text-xs font-bold text-[#14533C] tabular-nums pt-0.5 shrink-0">
                  {idx + 1}.
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#131C18] truncate">
                    {lead.prospectName}
                  </p>
                  <p className="text-xs text-[#526058] font-mono tabular-nums mt-0.5">
                    {lead.phoneNumber} · {lead.source} · {lead.status}
                  </p>
                  <p className="text-xs text-[#526058] mt-0.5">
                    Sales: {lead.salesName} · {formatIndonesianDate(lead.reportDate)}
                    {lead.surveyDate
                      ? ` · Survey ${formatIndonesianDate(lead.surveyDate)}${
                          lead.surveyTime ? ` ${lead.surveyTime}` : ''
                        }`
                      : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-3 text-xs text-[#526058] leading-relaxed">
            Data di atas akan ditambahkan berurutan ke baris terakhir sheet{' '}
            <span className="font-medium text-[#131C18]">{sheetTabTitle}</span>{' '}
            tanpa menghapus data sebelumnya.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 pb-safe sm:pb-0">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="min-h-[48px] px-4 rounded-xl border border-[#D4DBD6] text-sm font-semibold text-[#131C18] hover:bg-[#F7F8F7] active:scale-[0.98] transition-all disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isSubmitting}
              className="min-h-[48px] px-4 rounded-xl bg-[#14533C] text-white text-sm font-semibold hover:bg-[#0F3F2D] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mengirim...</span>
                </>
              ) : (
                <span>Konfirmasi & Kirim</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
