import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Home,
  ListChecks,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  createInitialFormValues,
  DEFAULT_SPREADSHEET_TITLE,
  formatIndonesianDateLong,
  getTodayIsoDate,
  LeadFormValues,
  LeadRecord,
} from './types/lead';
import {
  appendLeadsToSpreadsheet,
  createHarmoniaSpreadsheet,
  findExistingHarmoniaSpreadsheet,
  getAccessToken,
  getSpreadsheetMetadata,
  googleSignIn,
  initAuth,
  logoutGoogle,
  SpreadsheetMetadata,
} from './lib/googleSheets';
import { LeadForm } from './components/LeadForm';
import { LeadListAndExport } from './components/LeadListAndExport';
import { ConfirmSheetModal } from './components/ConfirmSheetModal';

const STORAGE_LEADS_KEY = 'harmonia_jatinangor_leads_v1';
const STORAGE_SALES_NAME_KEY = 'harmonia_jatinangor_last_sales';
const STORAGE_SHEET_ID_KEY = 'harmonia_jatinangor_sheet_id';

type ToastMessage = {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
};

function generateLeadId(): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `HRM-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export default function App() {
  const [leads, setLeads] = useState<LeadRecord[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_LEADS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [lastSalesName, setLastSalesName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_SALES_NAME_KEY) || '';
    } catch {
      return '';
    }
  });

  const [formValues, setFormValues] = useState<LeadFormValues>(() =>
    createInitialFormValues(lastSalesName)
  );
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);

  // Google Auth & Sheets states
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [linkedSheet, setLinkedSheet] = useState<SpreadsheetMetadata | null>(
    null
  );
  const [sheetError, setSheetError] = useState<string | null>(null);

  // Pending confirmation modal state
  const [pendingModalLeads, setPendingModalLeads] = useState<LeadRecord[]>([]);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [isSubmittingSheet, setIsSubmittingSheet] = useState<boolean>(false);
  const [queuedAfterLoginLeads, setQueuedAfterLoginLeads] = useState<
    LeadRecord[] | null
  >(null);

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

  // Persist leads to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LEADS_KEY, JSON.stringify(leads));
    } catch {
      // Ignore storage quota errors
    }
  }, [leads]);

  // Connect or resolve spreadsheet once access token is available
  const ensureLinkedSpreadsheet = useCallback(
    async (
      accessToken: string,
      currentUser: User | null
    ): Promise<SpreadsheetMetadata> => {
      setSheetError(null);
      const savedId = localStorage.getItem(STORAGE_SHEET_ID_KEY);
      if (savedId) {
        try {
          const meta = await getSpreadsheetMetadata(accessToken, savedId);
          setLinkedSheet(meta);
          return meta;
        } catch {
          localStorage.removeItem(STORAGE_SHEET_ID_KEY);
        }
      }

      const existing = await findExistingHarmoniaSpreadsheet(accessToken);
      if (existing) {
        localStorage.setItem(STORAGE_SHEET_ID_KEY, existing.spreadsheetId);
        setLinkedSheet(existing);
        return existing;
      }

      const { metadata, sharedWithOwner } = await createHarmoniaSpreadsheet(
        accessToken,
        currentUser?.email
      );
      localStorage.setItem(STORAGE_SHEET_ID_KEY, metadata.spreadsheetId);
      setLinkedSheet(metadata);
      showToast(
        'success',
        sharedWithOwner
          ? `File "${DEFAULT_SPREADSHEET_TITLE}" siap digunakan.`
          : `File "${DEFAULT_SPREADSHEET_TITLE}" berhasil dibuat di Google Sheets.`
      );
      return metadata;
    },
    [showToast]
  );

  // Initialize Firebase Auth state listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setNeedsAuth(false);
        ensureLinkedSpreadsheet(token, authedUser).catch((err) => {
          setSheetError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat konfigurasi Google Sheet.'
          );
        });
      },
      (firebaseUser) => {
        setUser(firebaseUser);
        setNeedsAuth(true);
        setLinkedSheet(null);
      }
    );
    return () => unsubscribe();
  }, [ensureLinkedSpreadsheet]);

  const recentSalesNames = useMemo(() => {
    const seen = new Set<string>();
    for (const item of leads) {
      const trimmed = item.salesName.trim();
      if (trimmed) seen.add(trimmed);
    }
    return Array.from(seen);
  }, [leads]);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setSheetError(null);
    try {
      const { user: signedUser, accessToken } = await googleSignIn();
      setUser(signedUser);
      setNeedsAuth(false);
      const sheetMeta = await ensureLinkedSpreadsheet(accessToken, signedUser);
      showToast(
        'success',
        `Masuk sebagai ${signedUser.email || 'Akun Google'}.`
      );

      if (queuedAfterLoginLeads && queuedAfterLoginLeads.length > 0) {
        setPendingModalLeads(queuedAfterLoginLeads);
        setQueuedAfterLoginLeads(null);
        setLinkedSheet(sheetMeta);
        setIsConfirmModalOpen(true);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan Google. Silakan coba lagi.';
      setSheetError(msg);
      showToast('error', msg);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logoutGoogle();
    setUser(null);
    setNeedsAuth(true);
    setLinkedSheet(null);
    showToast('info', 'Koneksi akun Google telah diputus.');
  };

  const upsertLeadFromForm = (): LeadRecord => {
    const nowIso = new Date().toISOString();
    const cleanedSales = formValues.salesName.trim();
    setLastSalesName(cleanedSales);
    try {
      localStorage.setItem(STORAGE_SALES_NAME_KEY, cleanedSales);
    } catch {
      // Ignore storage quota errors
    }

    if (editingLeadId) {
      let updatedRecord: LeadRecord | null = null;
      setLeads((prev) =>
        prev.map((item) => {
          if (item.id !== editingLeadId) return item;
          updatedRecord = {
            ...item,
            ...formValues,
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

  const initiateSheetSubmission = async (targetLeads: LeadRecord[]) => {
    const orderedLeads = [...targetLeads].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

    const token = getAccessToken();
    if (!token || needsAuth) {
      setQueuedAfterLoginLeads(orderedLeads);
      showToast(
        'info',
        'Silakan Sign in with Google terlebih dahulu, setelah masuk data akan langsung dikirim berurutan.'
      );
      await handleGoogleLogin();
      return;
    }

    try {
      if (!linkedSheet) {
        await ensureLinkedSpreadsheet(token, user);
      }
      setPendingModalLeads(orderedLeads);
      setIsConfirmModalOpen(true);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengakses Google Sheet.';
      setSheetError(msg);
      showToast('error', msg);
    }
  };

  const handleSubmitFormToSheet = () => {
    const pendingBefore = leads.filter((l) => l.syncState === 'local');
    const saved = upsertLeadFromForm();
    const combinedMap = new Map<string, LeadRecord>();
    for (const item of pendingBefore) {
      combinedMap.set(item.id, item);
    }
    combinedMap.set(saved.id, saved);
    void initiateSheetSubmission(Array.from(combinedMap.values()));
  };

  const handleConfirmSheetSend = async () => {
    const token = getAccessToken();
    if (!token) {
      setIsConfirmModalOpen(false);
      setNeedsAuth(true);
      showToast('error', 'Sesi Google berakhir. Silakan Sign in kembali.');
      return;
    }

    setIsSubmittingSheet(true);
    setSheetError(null);
    try {
      const targetSheet =
        linkedSheet || (await ensureLinkedSpreadsheet(token, user));
      const { metadata } = await appendLeadsToSpreadsheet(
        token,
        targetSheet.spreadsheetId,
        pendingModalLeads
      );

      const sentIds = new Set(pendingModalLeads.map((l) => l.id));
      const nowIso = new Date().toISOString();
      setLeads((prev) =>
        prev.map((item) =>
          sentIds.has(item.id)
            ? {
                ...item,
                syncState: 'synced',
                syncedAt: nowIso,
                sheetUrl: metadata.spreadsheetUrl,
              }
            : item
        )
      );

      setIsConfirmModalOpen(false);
      setPendingModalLeads([]);
      showToast(
        'success',
        `${sentIds.size} laporan prospek tersimpan di Google Sheet "${metadata.title}".`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengirim data ke Google Sheet.';
      setSheetError(msg);
      showToast('error', msg);
      if (msg.toLowerCase().includes('sesi google')) {
        setNeedsAuth(true);
        setIsConfirmModalOpen(false);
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
                Lihat Rekap ({leads.length})
              </a>
            </div>
          </div>
        </section>

        {/* Main Reporting & Export Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <LeadForm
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
              needsAuth={needsAuth}
              isLoggingIn={isLoggingIn}
              onGoogleLogin={handleGoogleLogin}
              onGoogleLogout={handleGoogleLogout}
              connectedEmail={user?.email || null}
              sheetUrl={linkedSheet?.spreadsheetUrl || null}
              sheetError={sheetError}
            />
          </div>

          <div className="lg:col-span-5 space-y-6">
            <LeadListAndExport
              leads={leads}
              onEditLead={handleEditLead}
              onDeleteLead={handleDeleteLead}
              onSyncSingleLead={(lead) => void initiateSheetSubmission([lead])}
              onSyncAllPending={(pending) =>
                void initiateSheetSubmission(pending)
              }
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
              Rekap ({leads.length})
            </span>
          </button>
        </div>
      </nav>

      {/* Confirmation Dialog before mutating Google Sheet */}
      <ConfirmSheetModal
        isOpen={isConfirmModalOpen}
        leadsToSubmit={pendingModalLeads}
        spreadsheetTitle={linkedSheet?.title || DEFAULT_SPREADSHEET_TITLE}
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
