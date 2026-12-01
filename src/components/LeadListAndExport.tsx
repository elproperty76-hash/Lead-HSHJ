import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CloudUpload,
  FileSpreadsheet,
  FileText,
  Flame,
  MessageCircle,
  Pencil,
  Search,
  ShieldAlert,
  Snowflake,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  formatIndonesianDate,
  formatWhatsAppUrl,
  LEAD_STATUSES,
  LeadRecord,
  LeadStatus,
} from '../types/lead';
import { exportLeadsToExcel, exportLeadsToPdf } from '../lib/exportReports';

interface LeadListAndExportProps {
  leads: LeadRecord[];
  onEditLead: (lead: LeadRecord) => void;
  onDeleteLead: (id: string) => void;
  onSyncSingleLead: (lead: LeadRecord) => void;
  onSyncAllPending: (pendingLeads: LeadRecord[]) => void;
  isSubmittingSheet: boolean;
}

const STATUS_STYLE: Record<
  LeadStatus,
  {
    icon: React.FC<{ className?: string }>;
    textClass: string;
  }
> = {
  Hot: { icon: Flame, textClass: 'text-[#B42318]' },
  Warm: { icon: Sun, textClass: 'text-[#B47B2B]' },
  Cold: { icon: Snowflake, textClass: 'text-[#1D4ED8]' },
  Spam: { icon: ShieldAlert, textClass: 'text-[#526058]' },
};

export const LeadListAndExport: React.FC<LeadListAndExportProps> = ({
  leads,
  onEditLead,
  onDeleteLead,
  onSyncSingleLead,
  onSyncAllPending,
  isSubmittingSheet,
}) => {
  const [statusFilter, setStatusFilter] = useState<'Semua' | LeadStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stats = useMemo(() => {
    return {
      total: leads.length,
      hot: leads.filter((l) => l.status === 'Hot').length,
      warm: leads.filter((l) => l.status === 'Warm').length,
      coldOrSpam: leads.filter((l) => l.status === 'Cold' || l.status === 'Spam')
        .length,
    };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      const matchesStatus =
        statusFilter === 'Semua' || lead.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        lead.prospectName.toLowerCase().includes(q) ||
        lead.phoneNumber.toLowerCase().includes(q) ||
        lead.salesName.toLowerCase().includes(q) ||
        lead.notes.toLowerCase().includes(q)
      );
    });
  }, [leads, statusFilter, searchQuery]);

  const pendingLeads = useMemo(
    () => leads.filter((l) => l.syncState === 'local'),
    [leads]
  );

  const handleDownloadExcel = () => {
    if (filteredLeads.length === 0) return;
    exportLeadsToExcel(
      filteredLeads,
      statusFilter === 'Semua' ? 'Semua Status' : `Status ${statusFilter}`
    );
  };

  const handleDownloadPdf = () => {
    if (filteredLeads.length === 0) return;
    exportLeadsToPdf(
      filteredLeads,
      statusFilter === 'Semua' ? 'Semua Status' : `Status ${statusFilter}`
    );
  };

  return (
    <section
      id="riwayat-ekspor"
      className="bg-white rounded-2xl border border-[#E2E6E3] p-5 sm:p-6 space-y-5"
    >
      {/* Header + Summary strip */}
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#526058]">
              Rekapitulasi & Unduh Dokumen
            </p>
            <h2 className="text-lg font-bold text-[#131C18] mt-0.5">
              Daftar Lead & Ekspor Laporan
            </h2>
          </div>
          <span className="text-xs font-mono font-semibold text-[#14533C] tabular-nums">
            {leads.length} total
          </span>
        </div>

        {/* 4-column KPI strip */}
        <div className="mt-4 grid grid-cols-4 divide-x divide-[#E2E6E3] border border-[#E2E6E3] rounded-xl bg-[#F7F8F7]">
          <div className="p-3 text-center">
            <span className="block text-[11px] font-medium text-[#526058]">
              Total
            </span>
            <span className="block text-xl font-bold font-mono text-[#131C18] tabular-nums mt-0.5">
              {stats.total}
            </span>
          </div>
          <div className="p-3 text-center">
            <span className="block text-[11px] font-medium text-[#B42318]">
              Hot
            </span>
            <span className="block text-xl font-bold font-mono text-[#B42318] tabular-nums mt-0.5">
              {stats.hot}
            </span>
          </div>
          <div className="p-3 text-center">
            <span className="block text-[11px] font-medium text-[#B47B2B]">
              Warm
            </span>
            <span className="block text-xl font-bold font-mono text-[#B47B2B] tabular-nums mt-0.5">
              {stats.warm}
            </span>
          </div>
          <div className="p-3 text-center">
            <span className="block text-[11px] font-medium text-[#526058]">
              Cold/Spam
            </span>
            <span className="block text-xl font-bold font-mono text-[#131C18] tabular-nums mt-0.5">
              {stats.coldOrSpam}
            </span>
          </div>
        </div>
      </div>

      {/* Download Excel & PDF + Batch Sync */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={filteredLeads.length === 0}
            className="min-h-[48px] px-4 rounded-xl border border-[#D4DBD6] bg-white text-[#131C18] text-xs sm:text-sm font-bold hover:bg-[#F7F8F7] active:scale-[0.98] transition-all flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#14533C] shrink-0" />
            <span>Download Excel</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={filteredLeads.length === 0}
            className="min-h-[48px] px-4 rounded-xl border border-[#D4DBD6] bg-white text-[#131C18] text-xs sm:text-sm font-bold hover:bg-[#F7F8F7] active:scale-[0.98] transition-all flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <FileText className="w-4 h-4 text-[#B42318] shrink-0" />
            <span>Download PDF</span>
          </button>
        </div>

        {pendingLeads.length > 0 && (
          <button
            type="button"
            onClick={() => onSyncAllPending(pendingLeads)}
            disabled={isSubmittingSheet}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#14533C]/10 text-[#14533C] text-xs sm:text-sm font-bold hover:bg-[#14533C]/15 active:scale-[0.99] transition-all flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
          >
            <CloudUpload className="w-4 h-4 shrink-0" />
            <span>
              Kirim {pendingLeads.length} Data Tersimpan Berurutan ke Sheet
            </span>
          </button>
        )}
      </div>

      {/* Search & Filter Tabs */}
      <div className="space-y-3 pt-1">
        <div className="relative">
          <Search className="w-4 h-4 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama prospek, nomor telepon, atau sales..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#D4DBD6] text-base sm:text-sm text-[#131C18] placeholder:text-[#8A968E] focus:outline-none focus:border-[#14533C] focus:ring-2 focus:ring-[#14533C]/15"
          />
        </div>

        <div
          className="flex items-center gap-1 p-1 bg-[#F1F4F2] rounded-xl overflow-x-auto"
          role="tablist"
          aria-label="Filter status prospek"
        >
          {(['Semua', ...LEAD_STATUSES] as const).map((tab) => {
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab)}
                className={`flex-1 min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-[#131C18] shadow-xs'
                    : 'text-[#526058] hover:text-[#131C18]'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* Lead Rows */}
      {filteredLeads.length === 0 ? (
        <div className="py-10 text-center border-t border-[#E2E6E3]">
          <p className="text-sm font-semibold text-[#131C18]">
            {leads.length === 0
              ? 'Belum ada laporan lead tersimpan'
              : 'Tidak ada data yang cocok dengan filter'}
          </p>
          <p className="text-xs text-[#526058] mt-1 max-w-xs mx-auto">
            {leads.length === 0
              ? 'Isi formulir laporan di atas lalu pilih Simpan Laporan atau Submit ke Google Sheet.'
              : 'Coba ubah kata kunci pencarian atau pilih tab filter Semua.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E2E6E3] border-t border-[#E2E6E3]">
          {filteredLeads.map((lead) => {
            const st = STATUS_STYLE[lead.status];
            const StatusIcon = st.icon;
            const waUrl = formatWhatsAppUrl(lead.phoneNumber);
            const isDeleting = confirmDeleteId === lead.id;

            return (
              <article key={lead.id} className="py-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[#131C18] leading-snug break-words">
                      {lead.prospectName}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#526058] mt-1">
                      <span className="font-mono tabular-nums text-[#131C18] font-medium">
                        {lead.phoneNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Sumber: {lead.source}</span>
                      <span aria-hidden="true">·</span>
                      <span>Sales: {lead.salesName}</span>
                    </div>
                  </div>

                  {/* Explicit icon + text status (never color-only or pill box) */}
                  <div
                    className={`flex items-center gap-1 text-xs font-bold shrink-0 ${st.textClass}`}
                  >
                    <StatusIcon className="w-3.5 h-3.5" />
                    <span>{lead.status}</span>
                  </div>
                </div>

                {/* Survey & Date metadata line */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#526058]">
                  <span className="font-mono tabular-nums">
                    Laporan: {formatIndonesianDate(lead.reportDate)}
                  </span>
                  {lead.surveyDate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#131C18] font-medium">
                        Survey: {lead.surveyDay ? `${lead.surveyDay}, ` : ''}
                        <span className="font-mono tabular-nums">
                          {formatIndonesianDate(lead.surveyDate)}
                        </span>
                        {lead.surveyTime ? (
                          <span className="font-mono tabular-nums">
                            {' '}
                            pukul {lead.surveyTime}
                          </span>
                        ) : null}
                      </span>
                    </>
                  )}
                </div>

                {lead.notes && (
                  <p className="text-xs text-[#34403A] leading-relaxed bg-[#F7F8F7] rounded-lg px-3 py-2">
                    {lead.notes}
                  </p>
                )}

                {/* Bottom row: Sync state + Mobile-friendly action buttons */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5 text-xs">
                    {lead.syncState === 'synced' ? (
                      <span className="inline-flex items-center gap-1 text-[#14533C] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Terkirim ke Sheet</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#B47B2B] font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Tersimpan Lokal</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-xs font-medium text-[#14533C] hover:bg-[#14533C]/10 transition-colors inline-flex items-center justify-center gap-1"
                        title="Hubungi via WhatsApp"
                        aria-label={`Chat WhatsApp ${lead.prospectName}`}
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span className="hidden sm:inline">WA</span>
                      </a>
                    )}

                    {lead.syncState === 'local' && (
                      <button
                        type="button"
                        onClick={() => onSyncSingleLead(lead)}
                        disabled={isSubmittingSheet}
                        className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-xs font-semibold text-[#14533C] hover:bg-[#14533C]/10 transition-colors inline-flex items-center justify-center gap-1 disabled:opacity-50"
                        title="Kirim ke Google Sheet"
                        aria-label={`Kirim ${lead.prospectName} ke Google Sheet`}
                      >
                        <CloudUpload className="w-4 h-4" />
                        <span className="hidden sm:inline">Kirim</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onEditLead(lead)}
                      className="min-h-[44px] min-w-[44px] rounded-xl text-[#526058] hover:text-[#131C18] hover:bg-[#F7F8F7] transition-colors inline-flex items-center justify-center"
                      title="Edit data"
                      aria-label={`Edit ${lead.prospectName}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    {isDeleting ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteLead(lead.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[44px] px-2.5 rounded-xl bg-[#B42318] text-white text-xs font-semibold"
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[44px] px-2 rounded-xl text-xs text-[#526058]"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(lead.id)}
                        className="min-h-[44px] min-w-[44px] rounded-xl text-[#526058] hover:text-[#B42318] hover:bg-[#FEF2F2] transition-colors inline-flex items-center justify-center"
                        title="Hapus data"
                        aria-label={`Hapus ${lead.prospectName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
