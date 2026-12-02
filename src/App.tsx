import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Home,
  ListChecks,
  LogOut,
  X,
} from 'lucide-react';
import {
  createInitialFormValues,
  DEFAULT_SPREADSHEET_TITLE,
  formatIndonesianDateLong,
  getTodayIsoDate,
  LeadFormValues,
  LeadRecord,
} from './types/lead';
import {
  clearUserSessionToken,
  getUserSessionToken,
  submitLeadsToServerSheet,
} from './lib/userAuth';
import { LeadForm } from './components/LeadForm';
import { LeadListAndExport } from './components/LeadListAndExport';
import { ConfirmSheetModal } from './components/ConfirmSheetModal';
import { LoginGate } from './components/LoginGate';

const STORAGE_LEADS_KEY_PREFIX = 'harmonia_jatinangor_leads_user_';
const STORAGE_SALES_NAME_PREFIX = 'harmonia_jatinangor_sales_user_';
const STORAGE_SHEET_URL_PREFIX = 'harmonia_jatinangor_sheet_url_user_';

type SalesAccount = {
  username: string;
  displayName: string;
};

type ToastMessage = {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
};

function generateLeadId(): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `HRM-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

function loadUserLeads(username: string): LeadRecord[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_LEADS_KEY_PREFIX}${username}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LeadRecord =>
        Boolean(
          item &&
            typeof item === 'object' &&
            (!item.ownerUid || item.ownerUid === username)
        )
    );
  } catch {
    return [];
  }
}

function loadUserSalesName(username: string, fallbackName: string): string {
  try {
    return (
      localStorage.getItem(`${STORAGE_SALES_NAME_PREFIX}${username}`) ||
      fallbackName
    );
  } catch {
    return fallbackName;
  }
}

function loadUserSheetUrl(username: string): string | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_SHEET_URL_PREFIX}${username}`);
    if (!raw) return null;
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [activeAccount, setActiveAccount] = useState<SalesAccount | null>(null);
  const [loadedUsername, setLoadedUsername] = useState<string | null>(null);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [lastSalesName, setLastSalesName] = useState<string>('');
  const [formValues, setFormValues] = useState<LeadFormValues>(() =>
    createInitialFormValues('')
  );
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);
  const [linkedSheetUrl, setLinkedSheetUrl] = useState<string | null>(null);

  // Pending confirmation modal state
  const [pendingModalLeads, setPendingModalLeads] = useState<LeadRecord[]>([]);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [isSubmittingSheet, setIsSubmittingSheet] = useState<boolean>(false);

  const [activeMobileTab, setActiveMobileTab] = useState<
    'beranda' | 'input' | 'riwayat'
  >('input');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (type: ToastMessage['type'], text: string) => {
      const id = String(Date.now());
      setToast({ id, type, text });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4800);
    return () => clearTimeout(timer);
  }, [toast]);

  const hydrateUserWorkspace = useCallback((account: SalesAccount) => {
    const userLeadsList = loadUserLeads(account.username);
    const userSales = loadUserSalesName(account.username, account.displayName);
    const savedSheetUrl = loadUserSheetUrl(account.username);
    setLeads(userLeadsList);
    setLastSalesName(userSales);
    setLinkedSheetUrl(savedSheetUrl);
    setEditingLeadId(null);
    setFormValues(createInitialFormValues(userSales));
    setLoadedUsername(account.username);
  }, []);

  const clearWorkspaceState = useCallback(() => {
    setLeads([]);
    setLastSalesName('');
    setEditingLeadId(null);
    setFormValues(createInitialFormValues(''));
    setPendingModalLeads([]);
    setIsConfirmModalOpen(false);
    setLinkedSheetUrl(null);
    setLoadedUsername(null);
  }, []);

  // Persist leads to localStorage strictly scoped to the logged-in username
  useEffect(() => {
    if (!activeAccount || loadedUsername !== activeAccount.username) return;
    try {
      localStorage.setItem(
        `${STORAGE_LEADS_KEY_PREFIX}${activeAccount.username}`,
        JSON.stringify(leads)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [leads, activeAccount, loadedUsername]);

  const targetSheetTabTitle = activeAccount?.username || 'Lead Sales';

  const userLeads = useMemo(() => {
    if (!activeAccount) return [];
    return leads.filter(
      (item) => !item.ownerUid || item.ownerUid === activeAccount.username
    );
  }, [leads, activeAccount]);

  const recentSalesNames = useMemo(() => {
    const seen = new Set<string>();
    for (const item of userLeads) {
      const trimmed = item.salesName.trim();
      if (trimmed) seen.add(trimmed);
    }
    return Array.from(seen);
  }, [userLeads]);

  const handleAccountLoginSuccess = (account: SalesAccount) => {
    setActiveAccount(account);
    hydrateUserWorkspace(account);
    showToast('success', `Selamat datang, ${account.displayName}.`);
  };

  const handleAccountLogout = () => {
    clearUserSessionToken();
    setActiveAccount(null);
    clearWorkspaceState();
    showToast('info', 'Anda telah keluar dari akun sales.');
  };

  const upsertLeadFromForm = (): LeadRecord => {
    const nowIso = new Date().toISOString();
    const cleanedSales = formValues.salesName.trim();
    const ownerUsername = activeAccount?.username || '';
    setLastSalesName(cleanedSales);
    if (ownerUsername) {
      try {
        localStorage.setItem(
          `${STORAGE_SALES_NAME_PREFIX}${ownerUsername}`,
          cleanedSales
        );
      } catch {
        // Ignore storage quota errors
      }
    }

    if (editingLeadId) {
      let updatedRecord: LeadRecord | null = null;
      setLeads((prev) =>
        prev.map((item) => {
          if (item.id !== editingLeadId) return item;
          updatedRecord = {
            ...item,
            ...formValues,
            ownerUid: ownerUsername,
            salesName: cleanedSales,
            prospectName: formValues.prospectName.trim(),
            phoneNumber: formValues.phoneNumber.trim(),
            notes: formValues.notes.trim(),
            updatedAt: nowIso,
            syncState: 'local',
          };
          return updatedRecord;
        })
      );
      setEditingLeadId(null);
      setFormValues(createInitialFormValues(cleanedSales));
      return (
        updatedRecord || {
          id: editingLeadId,
          ...formValues,
          ownerUid: ownerUsername,
          salesName: cleanedSales,
          prospectName: formValues.prospectName.trim(),
          phoneNumber: formValues.phoneNumber.trim(),
          notes: formValues.notes.trim(),
          createdAt: nowIso,
          updatedAt: nowIso,
          syncState: 'local',
        }
      );
    }

    const newRecord: LeadRecord = {
      id: generateLeadId(),
      ...formValues,
      ownerUid: ownerUsername,
      salesName: cleanedSales,
      prospectName: formValues.prospectName.trim(),
      phoneNumber: formValues.phoneNumber.trim(),
      notes: formValues.notes.trim(),
      createdAt: nowIso,
      updatedAt: nowIso,
      syncState: 'local',
    };
    setLeads((prev) => [newRecord, ...prev]);
    setFormValues(createInitialFormValues(cleanedSales));
    return newRecord;
  };

  const handleSaveLocal = () => {
    const saved = upsertLeadFromForm();
    showToast(
      'success',
      `Data prospek "${saved.prospectName}" tersimpan di perangkat.`
    );
  };

  const initiateSheetSubmission = (targetLeads: LeadRecord[]) => {
    if (!getUserSessionToken()) {
      handleAccountLogout();
      showToast(
        'error',
        'Sesi login sales berakhir. Silakan masuk kembali dengan username & password.'
      );
      return;
    }

    const orderedLeads = [...targetLeads].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    setPendingModalLeads(orderedLeads);
    setIsConfirmModalOpen(true);
  };

  const handleSubmitFormToSheet = () => {
    const pendingBefore = userLeads.filter((l) => l.syncState === 'local');
    const saved = upsertLeadFromForm();
    const combinedMap = new Map<string, LeadRecord>();
    for (const item of pendingBefore) {
      combinedMap.set(item.id, item);
    }
    combinedMap.set(saved.id, saved);
    initiateSheetSubmission(Array.from(combinedMap.values()));
  };

  const handleConfirmSheetSend = async () => {
    if (!getUserSessionToken()) {
      setIsConfirmModalOpen(false);
      handleAccountLogout();
      showToast(
        'error',
        'Sesi login sales berakhir. Silakan masuk kembali dengan username & password.'
      );
      return;
    }

    setIsSubmittingSheet(true);
    try {
      const result = await submitLeadsToServerSheet(pendingModalLeads);

      let validSheetUrl: string | null = null;
      if (result.spreadsheetUrl) {
        try {
          const parsedUrl = new URL(result.spreadsheetUrl);
          if (parsedUrl.protocol === 'https:') {
            validSheetUrl = parsedUrl.toString();
          }
        } catch {
          validSheetUrl = null;
        }
      }

      if (validSheetUrl && activeAccount) {
        setLinkedSheetUrl(validSheetUrl);
        try {
          localStorage.setItem(
            `${STORAGE_SHEET_URL_PREFIX}${activeAccount.username}`,
            validSheetUrl
          );
        } catch {
          // Ignore storage quota errors
        }
      }

      const sentIds = new Set(pendingModalLeads.map((l) => l.id));
      const nowIso = new Date().toISOString();
      setLeads((prev) =>
        prev.map((item) =>
          sentIds.has(item.id)
            ? {
                ...item,
                syncState: 'synced',
                syncedAt: nowIso,
                sheetUrl: validSheetUrl || item.sheetUrl,
              }
            : item
        )
      );

      setIsConfirmModalOpen(false);
      setPendingModalLeads([]);
      showToast(
        'success',
        `${sentIds.size} laporan prospek tersimpan di sheet "${result.sheetName}".`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengirim data ke Google Sheet.';
      showToast('error', msg);
      if (!getUserSessionToken() || msg.toLowerCase().includes('sesi login')) {
        setIsConfirmModalOpen(false);
        setActiveAccount(null);
        clearWorkspaceState();
      }
    } finally {
      setIsSubmittingSheet(false);
    }
  };

  const handleEditLead = (lead: LeadRecord) => {
    setEditingLeadId(lead.id);
    setFormValues({
      salesName: lead.salesName,
      reportDate: lead.reportDate,
      prospectName: lead.prospectName,
      phoneNumber: lead.phoneNumber,
      source: lead.source,
      status: lead.status,
      surveyDate: lead.surveyDate,
      surveyDay: lead.surveyDay,
      surveyTime: lead.surveyTime,
      notes: lead.notes,
    });
    document
      .getElementById('form-laporan')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDeleteLead = (id: string) => {
    setLeads((prev) => prev.filter((item) => item.id !== id));
    if (editingLeadId === id) {
      setEditingLeadId(null);
      setFormValues(createInitialFormValues(lastSalesName));
    }
    showToast('info', 'Laporan prospek dihapus dari daftar lokal.');
  };

  const scrollToSection = (
    id: string,
    tab: 'beranda' | 'input' | 'riwayat'
  ) => {
    setActiveMobileTab(tab);
    document.getElementById(id)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  if (!activeAccount || !getUserSessionToken()) {
    return <LoginGate onLoginSuccess={handleAccountLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-[#F7F8F7] text-[#131C18]">
      {/* Top Navigation Bar — strict 3-zone contract */}
      <header className="bg-white/95 backdrop-blur-md border-b border-[#E2E6E3] md:sticky md:top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3 md:gap-8">
          <a
            href="#beranda"
            className="text-[11px] sm:text-base lg:text-lg font-extrabold tracking-tight text-[#131C18] whitespace-nowrap truncate min-w-0"
          >
            HARMONIA STUDENT HOUSE JATINANGOR
          </a>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#526058]"
            aria-label="Navigasi utama"
          >
            <a
              href="#beranda"
              className="hover:text-[#131C18] transition-colors whitespace-nowrap shrink-0"
            >
              Beranda
            </a>
            <a
              href="#form-laporan"
              className="hover:text-[#131C18] transition-colors whitespace-nowrap shrink-0"
            >
              Input Lead
            </a>
            <a
              href="#riwayat-ekspor"
              className="hover:text-[#131C18] transition-colors whitespace-nowrap shrink-0"
            >
              Rekap & Ekspor
            </a>
          </nav>

          <div className="shrink-0">
            <a
              href="#form-laporan"
              className="min-h-[40px] px-3 sm:px-4 py-2 rounded-xl bg-[#14533C] text-white text-[11px] sm:text-xs font-bold hover:bg-[#0F3F2D] transition-colors inline-flex items-center justify-center whitespace-nowrap shrink-0"
            >
              Input Laporan
            </a>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50"
        >
          <div
            className={`rounded-xl border px-4 py-3 shadow-lg flex items-start justify-between gap-3 text-xs font-medium ${
              toast.type === 'success'
                ? 'bg-[#14533C] border-[#0F3F2D] text-white'
                : toast.type === 'error'
                ? 'bg-[#991B1B] border-[#7F1D1D] text-white'
                : 'bg-[#131C18] border-[#24322B] text-white'
            }`}
          >
            <div className="flex items-start gap-2.5 pt-0.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg hover:bg-white/10 shrink-0"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 md:pb-14 space-y-8">
        {/* Hero Landing Section */}
        <section id="beranda">
          <div className="bg-white rounded-2xl border border-[#E2E6E3] p-5 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <h1
                className="text-2xl sm:text-3xl font-extrabold text-[#131C18] tracking-tight leading-[1.15]"
                style={{ textWrap: 'balance' }}
              >
                Laporan Lead Sales & Jadwal Survey Prospek
              </h1>
              <p className="text-xs text-[#526058]">
                Hari ini: {formatIndonesianDateLong(getTodayIsoDate())}
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-[#526058]">
                <span className="font-semibold text-[#131C18]">
                  Sales: {activeAccount.displayName} ({activeAccount.username})
                </span>
                {linkedSheetUrl && (
                  <a
                    href={linkedSheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#14533C]/10 text-[#14533C] font-semibold hover:bg-[#14533C]/15 transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Buka Sheet</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleAccountLogout}
                  className="min-h-[34px] px-2.5 rounded-lg border border-[#D4DBD6] bg-white text-[#526058] font-medium hover:text-[#131C18] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Keluar Akun</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href="#form-laporan"
                className="min-h-[48px] px-6 rounded-xl bg-[#14533C] text-white text-sm font-bold hover:bg-[#0F3F2D] active:scale-[0.98] transition-all inline-flex items-center justify-center whitespace-nowrap"
              >
                Catat Lead Baru
              </a>
              <a
                href="#riwayat-ekspor"
                className="min-h-[48px] px-5 rounded-xl border border-[#D4DBD6] text-[#131C18] text-sm font-semibold hover:bg-[#F7F8F7] transition-colors inline-flex items-center justify-center whitespace-nowrap"
              >
                Lihat Rekap ({userLeads.length})
              </a>
            </div>
          </div>
        </section>

        {/* Main Reporting & Export Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <LeadForm
              key={activeAccount.username}
              values={formValues}
              onChange={setFormValues}
              onSaveLocal={handleSaveLocal}
              onSubmitToSheet={handleSubmitFormToSheet}
              isEditing={editingLeadId !== null}
              onCancelEdit={() => {
                setEditingLeadId(null);
                setFormValues(createInitialFormValues(lastSalesName));
              }}
              onReset={() => setFormValues(createInitialFormValues(lastSalesName))}
              recentSalesNames={recentSalesNames}
              isSubmittingSheet={isSubmittingSheet}
            />
          </div>

          <div className="lg:col-span-5 space-y-6">
            <LeadListAndExport
              key={activeAccount.username}
              leads={userLeads}
              onEditLead={handleEditLead}
              onDeleteLead={handleDeleteLead}
              onSyncSingleLead={(lead) => initiateSheetSubmission([lead])}
              onSyncAllPending={(pending) => initiateSheetSubmission(pending)}
              isSubmittingSheet={isSubmittingSheet}
            />
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E2E6E3] bg-white py-6 mb-16 md:mb-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#526058]">
          <p className="font-semibold text-[#131C18]">
            Harmonia Student House Jatinangor
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
            <p>{DEFAULT_SPREADSHEET_TITLE}</p>
            <p className="font-medium text-[#526058]">Creation by Luckies7</p>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (Thumb Zone Ergonomics, <= 15% sticky cap) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E6E3]"
        aria-label="Navigasi cepat mobile"
      >
        <div className="grid grid-cols-3 h-14 pb-safe">
          <button
            type="button"
            onClick={() => scrollToSection('beranda', 'beranda')}
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              activeMobileTab === 'beranda'
                ? 'text-[#14533C] font-bold'
                : 'text-[#526058]'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 leading-none">Beranda</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('form-laporan', 'input')}
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              activeMobileTab === 'input'
                ? 'text-[#14533C] font-bold'
                : 'text-[#526058]'
            }`}
          >
            <ClipboardList className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 leading-none">Input</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('riwayat-ekspor', 'riwayat')}
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              activeMobileTab === 'riwayat'
                ? 'text-[#14533C] font-bold'
                : 'text-[#526058]'
            }`}
          >
            <ListChecks className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 leading-none">
              Rekap ({userLeads.length})
            </span>
          </button>
        </div>
      </nav>

      {/* Confirmation Dialog before mutating Google Sheet */}
      <ConfirmSheetModal
        isOpen={isConfirmModalOpen}
        leadsToSubmit={pendingModalLeads}
        spreadsheetTitle={DEFAULT_SPREADSHEET_TITLE}
        sheetTabTitle={targetSheetTabTitle}
        isSubmitting={isSubmittingSheet}
        onConfirm={handleConfirmSheetSend}
        onCancel={() => {
          if (!isSubmittingSheet) {
            setIsConfirmModalOpen(false);
            setPendingModalLeads([]);
          }
        }}
      />
    </div>
  );
}
