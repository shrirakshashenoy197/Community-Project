import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentSnapshot } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Cloud,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  History,
  Loader2,
  Lock,
  LogIn,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AccessionImportModal } from '../components/AccessionImportModal';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  CreateAccessionPayload,
  parsePositiveAccessionInt,
  todayIsoDate,
  UpdateAccessionPayload,
  validateOptionalDdc,
  validateProposedAccessionNumber,
} from '../services/accessionRegisterService';
import {
  fetchAccessionPage,
  fetchAccessionRecordHistoryCloud,
  fetchAllAccessionRecordsForExportCloud,
  fetchServerAccessionCounts,
} from '../services/firestoreLibraryService';
import {
  ACCESSION_BOOK_STATUSES,
  ACCESSION_CONDITIONS,
  AccessionBookStatus,
  AccessionCondition,
  AccessionEditHistoryEntry,
  AccessionRecord,
  BOOK_CATEGORIES,
  BOOK_LANGUAGES,
  BookCategory,
  BookLanguage,
  BookTitle,
  EditConflictInfo,
} from '../types/library';
import {
  exportAccessionRegisterCsv,
  exportAccessionRegisterExcel,
} from '../utils/accessionCsvExcel';
import { matchesSearchTerms } from '../utils/unicodeSearch';

type SortOption =
  | 'acc-asc'
  | 'acc-desc'
  | 'title-asc'
  | 'title-desc'
  | 'author-asc'
  | 'date-desc';

type PrintMode = 'all' | 'range' | 'single';

const STATUS_TEXT_STYLE: Record<AccessionBookStatus, string> = {
  Available: 'text-[#15803D] font-semibold',
  Issued: 'text-[#B45309] font-semibold',
  'Under Maintenance': 'text-[#9A3412] font-semibold',
  Lost: 'text-[#B91C1C] font-semibold',
};

interface EntryFormState {
  useCustomAccession: boolean;
  customAccessionInput: string;
  linkedBookId: number | undefined;
  bookTitle: string;
  bookTitleKannada: string;
  authorName: string;
  authorNameKannada: string;
  ddc: string;
  category: BookCategory | '';
  publisher: string;
  edition: string;
  publicationYear: string;
  isbn: string;
  language: BookLanguage | '';
  shelfLocation: string;
  dateOfAccession: string;
  condition: AccessionCondition;
  status: AccessionBookStatus;
  notes: string;
}

function createInitialEntryForm(): EntryFormState {
  return {
    useCustomAccession: false,
    customAccessionInput: '',
    linkedBookId: undefined,
    bookTitle: '',
    bookTitleKannada: '',
    authorName: '',
    authorNameKannada: '',
    ddc: '',
    category: '',
    publisher: '',
    edition: '',
    publicationYear: '',
    isbn: '',
    language: '',
    shelfLocation: '',
    dateOfAccession: todayIsoDate(),
    condition: 'Good',
    status: 'Available',
    notes: '',
  };
}

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const LibraryAccessionListPage: React.FC = () => {
  const { user, isStaff, role, signInWithGoogle } = useAuth();
  const {
    state,
    cloudCounters,
    cloudConnected,
    getNextAccessionNo,
    addAccessionRecord,
    addAccessionRecordAsync,
    updateAccessionRecord,
    updateAccessionRecordAsync,
    deleteAccessionRecord,
    deleteAccessionRecordAsync,
    requestConfirm,
    navigateTo,
    notify,
  } = useLibrary();

  const localRecords = state.accessionRecords || [];
  const localEditHistory = state.accessionEditHistory || [];

  const cloudHasRecords = Boolean(cloudCounters && cloudCounters.totalAccessions > 0);
  const useCloudRegister = Boolean(cloudConnected && (isStaff || cloudHasRecords));
  const canModifyRecords = isStaff || (!user && !cloudHasRecords);

  const retiredCount =
    useCloudRegister && cloudCounters
      ? cloudCounters.retiredCount
      : (state.retiredAccessionNumbers || []).length;
  const nextAutoNumber = getNextAccessionNo();

  // Entry panel state
  const [entryPanelOpen, setEntryPanelOpen] = useState(false);
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [entryForm, setEntryForm] = useState<EntryFormState>(createInitialEntryForm);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);
  const [cataloguePickerQuery, setCataloguePickerQuery] = useState('');
  const [showCatalogueSuggestions, setShowCatalogueSuggestions] = useState(false);
  const bookTitleInputRef = useRef<HTMLInputElement | null>(null);
  const customAccInputRef = useRef<HTMLInputElement | null>(null);

  // Table search, filter, sort, pagination
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 300);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('acc-asc');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Server-side cloud pagination state (for 5,000+ records without loading all at once)
  const [cloudPageRecords, setCloudPageRecords] = useState<AccessionRecord[]>([]);
  const [cursorStack, setCursorStack] = useState<(DocumentSnapshot | null)[]>([null]);
  const [lastCloudCursor, setLastCloudCursor] = useState<DocumentSnapshot | null>(null);
  const [hasNextCloudPage, setHasNextCloudPage] = useState(false);
  const [loadingCloudPage, setLoadingCloudPage] = useState(false);
  const [cloudPageError, setCloudPageError] = useState<string | null>(null);
  const [cloudRefreshNonce, setCloudRefreshNonce] = useState(0);
  const [serverCounts, setServerCounts] = useState<{
    total: number;
    available: number;
    issued: number;
  } | null>(null);

  // Modals: Import, View, Edit, Print
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [viewingRecord, setViewingRecord] = useState<AccessionRecord | null>(null);
  const [cloudRecordHistory, setCloudRecordHistory] = useState<AccessionEditHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [editingRecord, setEditingRecord] = useState<AccessionRecord | null>(null);
  const [editingLoadedVersion, setEditingLoadedVersion] = useState<number>(1);
  const [editForm, setEditForm] = useState<UpdateAccessionPayload | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editConflict, setEditConflict] = useState<EditConflictInfo<AccessionRecord> | null>(null);

  // Export & Print state
  const [isExporting, setIsExporting] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printMode, setPrintMode] = useState<PrintMode>('all');
  const [printRangeFrom, setPrintRangeFrom] = useState<string>('1');
  const [printRangeTo, setPrintRangeTo] = useState<string>('5000');
  const [printSingleRecord, setPrintSingleRecord] = useState<AccessionRecord | null>(null);
  const [cloudPrintRecords, setCloudPrintRecords] = useState<AccessionRecord[] | null>(null);

  // Reset pagination cursor stack whenever query parameters change
  useEffect(() => {
    setCurrentPage(1);
    setCursorStack([null]);
    setLastCloudCursor(null);
  }, [debouncedSearch, statusFilter, categoryFilter, sortBy, pageSize]);

  // Live refresh when another librarian updates the shared Firestore counters
  useEffect(() => {
    if (!useCloudRegister) return;
    setCloudRefreshNonce((n) => n + 1);
  }, [cloudCounters?.updatedAt, useCloudRegister]);

  // Fetch exact server-side KPI counts (only 3 aggregate count queries, never downloads documents)
  useEffect(() => {
    if (!useCloudRegister) {
      setServerCounts(null);
      return;
    }
    let cancelled = false;
    fetchServerAccessionCounts()
      .then((counts) => {
        if (!cancelled) setServerCounts(counts);
      })
      .catch(() => {
        // Fallback smoothly to live cloudCounters document
      });
    return () => {
      cancelled = true;
    };
  }, [useCloudRegister, cloudCounters?.updatedAt, cloudRefreshNonce]);

  // Fetch current bounded page from Firestore (25 / 50 / 100 rows)
  const activeCursor = cursorStack[currentPage - 1] ?? null;

  useEffect(() => {
    if (!useCloudRegister) return;
    let cancelled = false;
    setLoadingCloudPage(true);
    setCloudPageError(null);

    fetchAccessionPage({
      pageSize,
      sortBy,
      statusFilter,
      categoryFilter,
      searchQuery: debouncedSearch,
      cursor: activeCursor,
    })
      .then((res) => {
        if (cancelled) return;
        setCloudPageRecords(res.items);
        setLastCloudCursor(res.lastCursor);
        setHasNextCloudPage(res.hasNextPage);
      })
      .catch((err) => {
        if (cancelled) return;
        setCloudPageError(
          err instanceof Error ? err.message : 'Unable to load accession page from cloud database.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingCloudPage(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    useCloudRegister,
    pageSize,
    sortBy,
    statusFilter,
    categoryFilter,
    debouncedSearch,
    activeCursor,
    cloudRefreshNonce,
  ]);

  // Fetch edit history from Firestore when viewing a record
  useEffect(() => {
    if (!viewingRecord || !useCloudRegister) {
      setCloudRecordHistory([]);
      return;
    }
    let cancelled = false;
    setLoadingHistory(true);
    fetchAccessionRecordHistoryCloud(viewingRecord.id)
      .then((entries) => {
        if (!cancelled) setCloudRecordHistory(entries);
      })
      .catch(() => {
        if (!cancelled) setCloudRecordHistory([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewingRecord, useCloudRegister]);

  // Local filtered & sorted table rows (used when in local browser mode)
  const localFilteredRecords = useMemo(() => {
    if (useCloudRegister) return [];
    const list = localRecords.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && (r.category || '') !== categoryFilter) return false;
      if (!debouncedSearch.trim()) return true;
      return matchesSearchTerms(
        [
          r.accessionNumber,
          r.bookTitle,
          r.bookTitleKannada,
          r.authorName,
          r.authorNameKannada,
          r.publisher,
          r.ddc,
          r.isbn,
          r.shelfLocation,
        ],
        debouncedSearch
      );
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'acc-asc':
          return a.accessionNumber - b.accessionNumber;
        case 'acc-desc':
          return b.accessionNumber - a.accessionNumber;
        case 'title-asc':
          return a.bookTitle.localeCompare(b.bookTitle) || a.accessionNumber - b.accessionNumber;
        case 'title-desc':
          return b.bookTitle.localeCompare(a.bookTitle) || a.accessionNumber - b.accessionNumber;
        case 'author-asc':
          return a.authorName.localeCompare(b.authorName) || a.accessionNumber - b.accessionNumber;
        case 'date-desc':
          return (
            b.dateOfAccession.localeCompare(a.dateOfAccession) ||
            b.accessionNumber - a.accessionNumber
          );
        default:
          return a.accessionNumber - b.accessionNumber;
      }
    });
    return list;
  }, [useCloudRegister, localRecords, debouncedSearch, statusFilter, categoryFilter, sortBy]);

  const totalLocalPages = Math.max(1, Math.ceil(localFilteredRecords.length / pageSize));
  const safeLocalPage = Math.min(currentPage, totalLocalPages);

  const displayedRecords = useMemo(() => {
    if (useCloudRegister) return cloudPageRecords;
    const start = (safeLocalPage - 1) * pageSize;
    return localFilteredRecords.slice(start, start + pageSize);
  }, [useCloudRegister, cloudPageRecords, localFilteredRecords, safeLocalPage, pageSize]);

  // Dashboard metrics (uses server counts in cloud mode so 5,000+ records never download at once)
  const metrics = useMemo(() => {
    if (useCloudRegister) {
      const totalAccessions =
        serverCounts?.total ?? cloudCounters?.totalAccessions ?? cloudPageRecords.length;
      const available =
        serverCounts?.available ?? cloudCounters?.totalAvailableAccessions ?? 0;
      const issued = serverCounts?.issued ?? cloudCounters?.totalIssuedAccessions ?? 0;
      const pageTitles = new Set(
        cloudPageRecords.map((r) => r.bookTitle.trim().toLowerCase())
      ).size;
      const pageAuthors = new Set(
        cloudPageRecords.map((r) => r.authorName.trim().toLowerCase())
      ).size;
      return {
        totalAccessions,
        uniqueTitles: pageTitles,
        uniqueAuthors: pageAuthors,
        available,
        issued,
        isCloudTotals: true,
      };
    }

    const titleSet = new Set<string>();
    const authorSet = new Set<string>();
    let available = 0;
    let issued = 0;
    for (const r of localRecords) {
      titleSet.add(r.bookTitle.trim().toLowerCase());
      authorSet.add(r.authorName.trim().toLowerCase());
      if (r.status === 'Available') available++;
      if (r.status === 'Issued') issued++;
    }
    return {
      totalAccessions: localRecords.length,
      uniqueTitles: titleSet.size,
      uniqueAuthors: authorSet.size,
      available,
      issued,
      isCloudTotals: false,
    };
  }, [useCloudRegister, serverCounts, cloudCounters, cloudPageRecords, localRecords]);

  // Existing catalogue search suggestions for optional quick-fill
  const catalogueSuggestions = useMemo(() => {
    const q = cataloguePickerQuery.trim();
    if (!q) return [];
    return state.books
      .filter((b) =>
        matchesSearchTerms(
          [b.title, b.titleKannada, b.author, b.authorKannada, b.id, b.bookNumber, b.ddc],
          q
        )
      )
      .slice(0, 8);
  }, [cataloguePickerQuery, state.books]);

  const viewingRecordHistory = useMemo(() => {
    if (!viewingRecord) return [];
    const localMatching = localEditHistory.filter((h) => h.recordId === viewingRecord.id);
    if (!useCloudRegister) return localMatching;
    const seen = new Set(cloudRecordHistory.map((h) => h.id));
    return [...cloudRecordHistory, ...localMatching.filter((h) => !seen.has(h.id))];
  }, [viewingRecord, localEditHistory, cloudRecordHistory, useCloudRegister]);

  // Records selected for printing
  const printSourceRecords = useCloudRegister
    ? cloudPrintRecords || cloudPageRecords
    : localRecords;

  const printableRangeRecords = useMemo(() => {
    const sorted = [...printSourceRecords].sort((a, b) => a.accessionNumber - b.accessionNumber);
    if (printMode === 'single' && printSingleRecord) {
      return [printSingleRecord];
    }
    if (printMode === 'range') {
      const fromNum = parsePositiveAccessionInt(printRangeFrom) ?? 1;
      const toNum = parsePositiveAccessionInt(printRangeTo) ?? Number.MAX_SAFE_INTEGER;
      const low = Math.min(fromNum, toNum);
      const high = Math.max(fromNum, toNum);
      return sorted.filter((r) => r.accessionNumber >= low && r.accessionNumber <= high);
    }
    return sorted;
  }, [printSourceRecords, printMode, printRangeFrom, printRangeTo, printSingleRecord]);

  // Live validation feedback for manual historical accession number
  const customAccessionLiveWarning = useMemo(() => {
    if (!entryForm.useCustomAccession || !entryForm.customAccessionInput.trim()) return null;
    const parsed = parsePositiveAccessionInt(entryForm.customAccessionInput);
    if (parsed === null) {
      return 'Enter a whole positive number (e.g. 1, 250, 1050).';
    }
    if (!useCloudRegister) {
      const check = validateProposedAccessionNumber(state, parsed);
      return check.valid ? null : check.error || 'Duplicate or retired accession number.';
    }
    return null;
  }, [entryForm.useCustomAccession, entryForm.customAccessionInput, state, useCloudRegister]);

  const handleSelectExistingBook = (book: BookTitle) => {
    setEntryForm((prev) => ({
      ...prev,
      linkedBookId: book.id,
      bookTitle: book.title,
      bookTitleKannada: book.titleKannada || '',
      authorName:
        book.author && book.author !== 'Author to be confirmed' ? book.author : 'Unknown',
      authorNameKannada: book.authorKannada || '',
      ddc: book.ddc || '',
      category: book.category,
      publisher: book.publisher || '',
      edition: book.edition || '',
      publicationYear: book.publicationYear || '',
      isbn: book.isbn || '',
      language: book.language || '',
      shelfLocation: book.localShelfLabel || '',
    }));
    setCataloguePickerQuery('');
    setShowCatalogueSuggestions(false);
    setEntryError(null);
  };

  const handleClearEntryForm = () => {
    setEntryForm(createInitialEntryForm());
    setCataloguePickerQuery('');
    setEntryError(null);
  };

  const submitEntry = async (keepOpenForNext: boolean) => {
    if (savingEntry) return;
    setEntryError(null);
    const cleanTitle = entryForm.bookTitle.trim();
    const cleanAuthor = entryForm.authorName.trim();

    if (!cleanTitle) {
      setEntryError('Book Name is required.');
      return;
    }
    if (!cleanAuthor) {
      setEntryError('Author Name is required. Click "Unknown" if the author is not listed.');
      return;
    }
    const ddcCheck = validateOptionalDdc(entryForm.ddc);
    if (!ddcCheck.valid) {
      setEntryError(ddcCheck.error || 'Invalid DDC format.');
      return;
    }

    let customNum: number | undefined;
    if (entryForm.useCustomAccession) {
      const parsed = parsePositiveAccessionInt(entryForm.customAccessionInput);
      if (parsed === null) {
        setEntryError(
          'Enter a valid positive whole number for the original historical accession number, or uncheck manual entry to auto-generate.'
        );
        return;
      }
      customNum = parsed;
    }

    const payload: CreateAccessionPayload = {
      customAccessionNumber: customNum,
      linkedBookId: entryForm.linkedBookId,
      bookTitle: cleanTitle,
      bookTitleKannada: entryForm.bookTitleKannada.trim() || undefined,
      authorName: cleanAuthor,
      authorNameKannada: entryForm.authorNameKannada.trim() || undefined,
      ddc: entryForm.ddc.trim() || undefined,
      category: entryForm.category || undefined,
      publisher: entryForm.publisher.trim() || undefined,
      edition: entryForm.edition.trim() || undefined,
      publicationYear: entryForm.publicationYear.trim() || undefined,
      isbn: entryForm.isbn.trim() || undefined,
      language: entryForm.language || undefined,
      shelfLocation: entryForm.shelfLocation.trim() || undefined,
      dateOfAccession: entryForm.dateOfAccession || todayIsoDate(),
      condition: entryForm.condition,
      status: entryForm.status,
      notes: entryForm.notes.trim() || undefined,
    };

    setSavingEntry(true);
    try {
      const res = isStaff
        ? await addAccessionRecordAsync(payload)
        : addAccessionRecord(payload);

      if (!res.ok) {
        setEntryError(res.error || 'Could not save accession record.');
        return;
      }

      if (useCloudRegister) {
        setCloudRefreshNonce((n) => n + 1);
      }

      if (keepOpenForNext) {
        setEntryForm({
          ...createInitialEntryForm(),
          useCustomAccession: entryForm.useCustomAccession,
          dateOfAccession: entryForm.dateOfAccession || todayIsoDate(),
        });
        setCataloguePickerQuery('');
        window.setTimeout(() => {
          if (entryForm.useCustomAccession && customAccInputRef.current) {
            customAccInputRef.current.focus();
          } else if (bookTitleInputRef.current) {
            bookTitleInputRef.current.focus();
          }
        }, 30);
      } else {
        handleClearEntryForm();
        setEntryPanelOpen(false);
      }
    } finally {
      setSavingEntry(false);
    }
  };

  const populateEditFormFromRecord = useCallback((record: AccessionRecord) => {
    setEditingRecord(record);
    setEditingLoadedVersion(record.version ?? 1);
    setEditConflict(null);
    setEditError(null);
    setEditForm({
      bookTitle: record.bookTitle,
      bookTitleKannada: record.bookTitleKannada || '',
      authorName: record.authorName,
      authorNameKannada: record.authorNameKannada || '',
      ddc: record.ddc || '',
      category: record.category,
      publisher: record.publisher || '',
      edition: record.edition || '',
      publicationYear: record.publicationYear || '',
      isbn: record.isbn || '',
      language: record.language,
      shelfLocation: record.shelfLocation || '',
      dateOfAccession: record.dateOfAccession,
      condition: record.condition,
      status: record.status,
      notes: record.notes || '',
    });
  }, []);

  const openEditModal = (record: AccessionRecord) => {
    if (!canModifyRecords) {
      notify('error', 'Sign in with an authorized Librarian or Admin account to edit records.');
      return;
    }
    populateEditFormFromRecord(record);
  };

  const saveEditWithOptions = async (forceOverwrite: boolean) => {
    if (!editingRecord || !editForm || savingEdit) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      if (isStaff) {
        const res = await updateAccessionRecordAsync(
          editingRecord.id,
          editingRecord.accessionNumber,
          editForm,
          editingLoadedVersion,
          forceOverwrite
        );
        if (res.conflict) {
          setEditConflict(res.conflict);
          return;
        }
        if (!res.ok) {
          setEditError(res.error || 'Could not update record in shared database.');
          return;
        }
        setCloudRefreshNonce((n) => n + 1);
        if (viewingRecord && viewingRecord.id === editingRecord.id && res.record) {
          setViewingRecord(res.record);
        }
        setEditingRecord(null);
        setEditForm(null);
        setEditConflict(null);
        return;
      }

      const res = updateAccessionRecord(editingRecord.id, editForm);
      if (!res.ok) {
        setEditError(res.error || 'Could not update record.');
        return;
      }
      setEditingRecord(null);
      setEditForm(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    void saveEditWithOptions(false);
  };

  const handleDeleteRequest = (record: AccessionRecord) => {
    if (!canModifyRecords) {
      notify('error', 'Sign in with an authorized Librarian or Admin account to delete records.');
      return;
    }
    if (record.status === 'Issued') {
      notify(
        'error',
        `Accession No. ${record.accessionNumber} is currently issued. Record its return in Issue & Return before deleting.`
      );
      return;
    }
    requestConfirm({
      title: `Delete Accession No. ${record.accessionNumber}?`,
      message: `Are you sure you want to remove Accession No. ${record.accessionNumber} ("${record.bookTitle}" by ${record.authorName}) from the register? Accession number ${record.accessionNumber} will be permanently retired and will never be reused for another book.`,
      confirmLabel: 'Delete & Retire Number',
      destructive: true,
      onConfirm: () => {
        if (isStaff) {
          void deleteAccessionRecordAsync(record.id, record.accessionNumber).then((res) => {
            if (res.ok) {
              setCloudRefreshNonce((n) => n + 1);
              if (viewingRecord?.id === record.id) {
                setViewingRecord(null);
              }
            }
          });
        } else {
          const deleted = deleteAccessionRecord(record.id);
          if (deleted && viewingRecord?.id === record.id) {
            setViewingRecord(null);
          }
        }
      },
    });
  };

  const handleExportRecords = async (format: 'csv' | 'excel') => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const exportList = useCloudRegister
        ? await fetchAllAccessionRecordsForExportCloud()
        : localRecords;
      if (exportList.length === 0) {
        notify('error', 'No accession records available to export.');
        return;
      }
      if (format === 'csv') {
        exportAccessionRegisterCsv(exportList);
      } else {
        exportAccessionRegisterExcel(exportList);
      }
      notify(
        'success',
        `Exported ${exportList.length.toLocaleString()} accession records as ${format.toUpperCase()}.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Failed to export accession register.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const openPrintRegisterModal = async () => {
    if (useCloudRegister) {
      setIsExporting(true);
      try {
        const allCloud = await fetchAllAccessionRecordsForExportCloud();
        setCloudPrintRecords(allCloud);
        if (allCloud.length > 0) {
          const nums = allCloud.map((r) => r.accessionNumber);
          setPrintRangeFrom(String(Math.min(...nums)));
          setPrintRangeTo(String(Math.max(...nums)));
        }
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'Failed to load cloud records for printing.'
        );
        return;
      } finally {
        setIsExporting(false);
      }
    } else if (localRecords.length > 0) {
      const nums = localRecords.map((r) => r.accessionNumber);
      setPrintRangeFrom(String(Math.min(...nums)));
      setPrintRangeTo(String(Math.max(...nums)));
    }
    setPrintModalOpen(true);
  };

  const triggerPrint = (mode: PrintMode, singleRec?: AccessionRecord) => {
    setPrintMode(mode);
    if (mode === 'single' && singleRec) {
      setPrintSingleRecord(singleRec);
    } else {
      setPrintSingleRecord(null);
    }
    setPrintModalOpen(false);
    window.setTimeout(() => {
      window.print();
    }, 100);
  };

  const editingHasActiveLoan = useMemo(() => {
    if (!editingRecord) return false;
    return state.transactions.some(
      (t) => t.copyId === editingRecord.copyId && t.status === 'Issued'
    );
  }, [editingRecord, state.transactions]);

  const handleNextPage = () => {
    if (useCloudRegister) {
      if (!hasNextCloudPage || !lastCloudCursor) return;
      setCursorStack((prev) => {
        const next = [...prev];
        next[currentPage] = lastCloudCursor;
        return next;
      });
      setCurrentPage((p) => p + 1);
    } else {
      setCurrentPage((p) => Math.min(totalLocalPages, p + 1));
    }
  };

  const handlePreviousPage = () => {
    setCurrentPage((p) => Math.max(1, p - 1));
  };

  return (
    <div className="space-y-6">
      {/* SCREEN UI (hidden during print) */}
      <div className="space-y-6 print:hidden">
        {/* Page Header */}
        <section className="flex flex-col gap-4 border-b border-[#E6E1D6] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7377]">
                Official School Library Register
              </p>
              {useCloudRegister && (
                <span className="inline-flex items-center gap-1 rounded border border-[#B8DDD9] bg-[#EEF6F6] px-2 py-0.5 text-[11px] font-semibold text-[#0D7377]">
                  <Cloud className="h-3 w-3" />
                  Shared Cloud Sync
                </span>
              )}
            </div>
            <h2 className="mt-1 font-serif text-2xl font-bold text-[#0F2342] sm:text-3xl">
              Library Accession List
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Enter each physical book with its permanent sequential or historical accession number
              (1 to 5,000+). Numbers are protected against duplicates across multiple librarians
              and never reused if deleted.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canModifyRecords ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEntryPanelOpen((prev) => !prev);
                    setEntryError(null);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0D7377] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0A5C60] whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  {entryPanelOpen ? 'Hide Entry Form' : 'Enter Accession Number'}
                </button>
                <button
                  type="button"
                  onClick={() => setImportModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3.5 py-2 text-sm font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4 text-[#0D7377] shrink-0" />
                  Import CSV / Excel
                </button>
              </>
            ) : !user ? (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F2342] px-4 py-2 text-sm font-medium text-white hover:bg-[#19355F] whitespace-nowrap shrink-0"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                Sign In to Add / Edit
              </button>
            ) : null}

            <button
              type="button"
              disabled={metrics.totalAccessions === 0 || isExporting}
              onClick={() => void handleExportRecords('csv')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm font-medium text-[#0F2342] hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4 text-slate-500 shrink-0" />
              {isExporting ? 'Exporting...' : 'Export CSV'}
            </button>
            <button
              type="button"
              disabled={metrics.totalAccessions === 0 || isExporting}
              onClick={() => void handleExportRecords('excel')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm font-medium text-[#0F2342] hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4 text-slate-500 shrink-0" />
              Export Excel
            </button>
            <button
              type="button"
              disabled={metrics.totalAccessions === 0 || isExporting}
              onClick={() => void openPrintRegisterModal()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm font-medium text-[#0F2342] hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4 text-slate-500 shrink-0" />
              Print Register
            </button>
          </div>
        </section>

        {/* Read-Only Role Notice for Viewer / Signed-Out Cloud Browse */}
        {!canModifyRecords && (
          <div className="flex flex-col gap-2 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-4 py-3 text-xs text-slate-700 sm:flex-row sm:items-center sm:justify-between">
            <p>
              {user ? (
                <>
                  Signed in as <strong>{user.displayName || user.email}</strong> (Role:{' '}
                  <span className="font-semibold capitalize">{role}</span>). You have read-only
                  access. Ask the Head Librarian / Admin to grant Librarian permissions to add or
                  edit accession entries.
                </>
              ) : (
                <>
                  Viewing the shared school accession register in read-only mode. Sign in with an
                  authorized Librarian or Admin Google account to add, edit, import, or delete
                  records.
                </>
              )}
            </p>
            {!user && (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 self-start rounded-md bg-[#0F2342] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#19355F] whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                Staff Sign In
              </button>
            )}
          </div>
        )}

        {/* Summary KPI Strip */}
        <section
          aria-label="Accession Register Summary"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        >
          <div className="rounded-xl border border-[#E6E1D6] bg-white px-4 py-3.5">
            <p className="text-xs font-medium text-slate-500">Total Accession Numbers</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0F2342] tabular-nums">
              {metrics.totalAccessions.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {retiredCount > 0 ? `${retiredCount} retired` : 'Sequential register'}
            </p>
          </div>
          <div className="rounded-xl border border-[#E6E1D6] bg-white px-4 py-3.5">
            <p className="text-xs font-medium text-slate-500">Book Names</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0F2342] tabular-nums">
              {metrics.uniqueTitles.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {metrics.isCloudTotals ? 'Distinct titles on page' : 'Distinct titles registered'}
            </p>
          </div>
          <div className="rounded-xl border border-[#E6E1D6] bg-white px-4 py-3.5">
            <p className="text-xs font-medium text-slate-500">Author Names</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0F2342] tabular-nums">
              {metrics.uniqueAuthors.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {metrics.isCloudTotals ? 'Distinct authors on page' : 'Distinct authors listed'}
            </p>
          </div>
          <div className="rounded-xl border border-[#E6E1D6] bg-white px-4 py-3.5">
            <p className="text-xs font-medium text-slate-500">Available / Issued</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0D7377] tabular-nums">
              {metrics.available.toLocaleString()}
              <span className="mx-1 text-base font-normal text-slate-400">/</span>
              <span className="text-[#B45309]">{metrics.issued.toLocaleString()}</span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">Synced with Issue &amp; Return</p>
          </div>
          <div className="col-span-2 rounded-xl border border-[#E6E1D6] bg-white px-4 py-3.5 sm:col-span-1">
            <p className="text-xs font-medium text-slate-500">Next Auto Accession No.</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0F2342] tabular-nums">
              #{nextAutoNumber.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {useCloudRegister ? 'Atomic cloud counter' : 'Monotonic counter'}
            </p>
          </div>
        </section>

        {/* Inline Accession Entry Panel */}
        {entryPanelOpen && canModifyRecords && (
          <section className="rounded-xl border border-[#DCD6C8] bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E1D6] bg-[#FAF8F4] px-5 py-3.5">
              <div>
                <h3 className="font-serif text-base font-bold text-[#0F2342]">
                  Register Physical Book Accession Number
                </h3>
                <p className="text-xs text-slate-600">
                  Fields marked with <span className="font-semibold text-[#B91C1C]">*</span> are
                  required. Optional Kannada and bibliographic details can be added now or later.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEntryPanelOpen(false)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-[#ECE7DC] hover:text-[#0F2342]"
                aria-label="Close accession entry form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitEntry(false);
              }}
              className="space-y-5 p-5"
            >
              {/* Optional quick-fill from existing school catalogue */}
              <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <label
                    htmlFor="catalogue-quick-link"
                    className="text-xs font-semibold text-[#0F2342]"
                  >
                    Quick-fill from existing St. Dominic&apos;s catalogue (optional)
                  </label>
                  {entryForm.linkedBookId && (
                    <div className="flex items-center gap-2 text-xs text-[#0D7377]">
                      <span>Linked to Catalogue Book #{entryForm.linkedBookId}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEntryForm((prev) => ({ ...prev, linkedBookId: undefined }))
                        }
                        className="underline hover:text-[#0F2342]"
                      >
                        Unlink
                      </button>
                    </div>
                  )}
                </div>
                <div className="relative mt-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="catalogue-quick-link"
                    type="text"
                    value={cataloguePickerQuery}
                    onFocus={() => setShowCatalogueSuggestions(true)}
                    onChange={(e) => {
                      setCataloguePickerQuery(e.target.value);
                      setShowCatalogueSuggestions(true);
                    }}
                    placeholder="Type an existing book title, author, or Book # to auto-fill Book Name & Author..."
                    className="w-full rounded-lg border border-[#DCD6C8] bg-white py-1.5 pl-8 pr-3 text-xs text-[#102036] placeholder:text-slate-400 focus:border-[#0D7377] focus:outline-none"
                  />
                  {showCatalogueSuggestions && catalogueSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-[#DCD6C8] bg-white shadow-lg">
                      {catalogueSuggestions.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => handleSelectExistingBook(b)}
                          className="flex w-full items-start justify-between gap-3 border-b border-[#F3EFE6] px-3 py-2 text-left text-xs hover:bg-[#FAF8F4] last:border-b-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#0F2342]">{b.title}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {b.author || 'Unknown'} {b.ddc ? `· DDC ${b.ddc}` : ''}
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400 shrink-0">
                            Book #{b.id}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Primary Core Fields: Accession Number, Book Name, Author Name */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                {/* Accession Number */}
                <div className="md:col-span-3">
                  <label
                    htmlFor="acc-number-input"
                    className="block text-xs font-semibold text-[#0F2342]"
                  >
                    Accession Number <span className="text-[#B91C1C]">*</span>
                  </label>
                  {entryForm.useCustomAccession ? (
                    <input
                      ref={customAccInputRef}
                      id="acc-number-input"
                      type="text"
                      inputMode="numeric"
                      value={entryForm.customAccessionInput}
                      onChange={(e) =>
                        setEntryForm((prev) => ({
                          ...prev,
                          customAccessionInput: e.target.value,
                        }))
                      }
                      placeholder={`e.g. ${nextAutoNumber}`}
                      className="mt-1.5 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm font-semibold text-[#0F2342] tabular-nums focus:border-[#0D7377] focus:outline-none"
                    />
                  ) : (
                    <div
                      id="acc-number-input"
                      className="mt-1.5 flex items-center justify-between rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] px-3 py-2 font-mono text-sm font-bold text-[#0F2342] tabular-nums"
                    >
                      <span>{nextAutoNumber}</span>
                      <span className="font-sans text-[11px] font-medium text-[#0D7377]">
                        Auto
                      </span>
                    </div>
                  )}

                  <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
                    <input
                      type="checkbox"
                      checked={entryForm.useCustomAccession}
                      onChange={(e) =>
                        setEntryForm((prev) => ({
                          ...prev,
                          useCustomAccession: e.target.checked,
                          customAccessionInput: e.target.checked
                            ? prev.customAccessionInput || ''
                            : '',
                        }))
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-[#0D7377] focus:ring-[#0D7377]"
                    />
                    <span>Enter original historical number</span>
                  </label>
                  {customAccessionLiveWarning && (
                    <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                      {customAccessionLiveWarning}
                    </p>
                  )}
                </div>

                {/* Book Name */}
                <div className="md:col-span-5">
                  <label
                    htmlFor="acc-book-title"
                    className="block text-xs font-semibold text-[#0F2342]"
                  >
                    Book Name <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    ref={bookTitleInputRef}
                    id="acc-book-title"
                    type="text"
                    required
                    value={entryForm.bookTitle}
                    onChange={(e) =>
                      setEntryForm((prev) => ({ ...prev, bookTitle: e.target.value }))
                    }
                    placeholder="Enter book title as written in the physical register"
                    className="mt-1.5 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                {/* Author Name */}
                <div className="md:col-span-4">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="acc-author-name"
                      className="block text-xs font-semibold text-[#0F2342]"
                    >
                      Author Name <span className="text-[#B91C1C]">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEntryForm((prev) => ({ ...prev, authorName: 'Unknown' }))
                      }
                      className="text-[11px] font-medium text-[#0D7377] hover:underline"
                    >
                      Set &quot;Unknown&quot;
                    </button>
                  </div>
                  <input
                    id="acc-author-name"
                    type="text"
                    required
                    value={entryForm.authorName}
                    onChange={(e) =>
                      setEntryForm((prev) => ({ ...prev, authorName: e.target.value }))
                    }
                    placeholder='Author name (or "Unknown")'
                    className="mt-1.5 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>
              </div>

              {/* Optional Kannada Title & Author Fields (UTF-8 Kannada Unicode) */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="acc-book-title-kn"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Kannada Book Name (ಕನ್ನಡ ಪುಸ್ತಕದ ಹೆಸರು · Optional)
                  </label>
                  <input
                    id="acc-book-title-kn"
                    type="text"
                    value={entryForm.bookTitleKannada}
                    onChange={(e) =>
                      setEntryForm((prev) => ({ ...prev, bookTitleKannada: e.target.value }))
                    }
                    placeholder="ಉದಾ: ವಿಜ್ಞಾನ ಜಗತ್ತು"
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="acc-author-name-kn"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Kannada Author Name (ಕನ್ನಡ ಲೇಖಕರ ಹೆಸರು · Optional)
                  </label>
                  <input
                    id="acc-author-name-kn"
                    type="text"
                    value={entryForm.authorNameKannada}
                    onChange={(e) =>
                      setEntryForm((prev) => ({ ...prev, authorNameKannada: e.target.value }))
                    }
                    placeholder="ಉದಾ: ಕುವೆಂಪು"
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>
              </div>

              {/* Expandable Optional Details */}
              <div className="border-t border-[#EFECE4] pt-3">
                <button
                  type="button"
                  onClick={() => setShowOptionalFields((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2342] hover:text-[#0D7377]"
                >
                  {showOptionalFields ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                  {showOptionalFields
                    ? 'Hide optional bibliographic & shelf details'
                    : 'Add optional details (DDC, Category, Publisher, Edition, Year, ISBN, Shelf, Condition)'}
                </button>

                {showOptionalFields && (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        DDC Number
                      </label>
                      <input
                        type="text"
                        value={entryForm.ddc}
                        onChange={(e) =>
                          setEntryForm((prev) => ({ ...prev, ddc: e.target.value }))
                        }
                        placeholder="e.g. 500 or 894.814"
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 font-mono text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Book Category
                      </label>
                      <select
                        value={entryForm.category}
                        onChange={(e) =>
                          setEntryForm((prev) => ({
                            ...prev,
                            category: e.target.value as BookCategory | '',
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      >
                        <option value="">Auto-detect from title/DDC</option>
                        {BOOK_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Publisher
                      </label>
                      <input
                        type="text"
                        value={entryForm.publisher}
                        onChange={(e) =>
                          setEntryForm((prev) => ({ ...prev, publisher: e.target.value }))
                        }
                        placeholder="Optional"
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">Edition</label>
                      <input
                        type="text"
                        value={entryForm.edition}
                        onChange={(e) =>
                          setEntryForm((prev) => ({ ...prev, edition: e.target.value }))
                        }
                        placeholder="e.g. 1st, 2nd Revised"
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Year of Publication
                      </label>
                      <input
                        type="text"
                        value={entryForm.publicationYear}
                        onChange={(e) =>
                          setEntryForm((prev) => ({
                            ...prev,
                            publicationYear: e.target.value,
                          }))
                        }
                        placeholder="e.g. 2018"
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 font-mono text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">ISBN</label>
                      <input
                        type="text"
                        value={entryForm.isbn}
                        onChange={(e) =>
                          setEntryForm((prev) => ({ ...prev, isbn: e.target.value }))
                        }
                        placeholder="Optional"
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 font-mono text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">Language</label>
                      <select
                        value={entryForm.language}
                        onChange={(e) =>
                          setEntryForm((prev) => ({
                            ...prev,
                            language: e.target.value as BookLanguage | '',
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      >
                        <option value="">Auto-detect</option>
                        {BOOK_LANGUAGES.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Shelf Location
                      </label>
                      <input
                        type="text"
                        value={entryForm.shelfLocation}
                        onChange={(e) =>
                          setEntryForm((prev) => ({ ...prev, shelfLocation: e.target.value }))
                        }
                        placeholder="e.g. Rack A · Shelf 2"
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Date of Accession
                      </label>
                      <input
                        type="date"
                        value={entryForm.dateOfAccession}
                        onChange={(e) =>
                          setEntryForm((prev) => ({
                            ...prev,
                            dateOfAccession: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Physical Condition
                      </label>
                      <select
                        value={entryForm.condition}
                        onChange={(e) =>
                          setEntryForm((prev) => ({
                            ...prev,
                            condition: e.target.value as AccessionCondition,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      >
                        {ACCESSION_CONDITIONS.map((cond) => (
                          <option key={cond} value={cond}>
                            {cond}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Book Status
                      </label>
                      <select
                        value={entryForm.status}
                        onChange={(e) =>
                          setEntryForm((prev) => ({
                            ...prev,
                            status: e.target.value as AccessionBookStatus,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      >
                        {ACCESSION_BOOK_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">Notes</label>
                      <input
                        type="text"
                        value={entryForm.notes}
                        onChange={(e) =>
                          setEntryForm((prev) => ({ ...prev, notes: e.target.value }))
                        }
                        placeholder="Remarks or register page no."
                        className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {entryError && (
                <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                  {entryError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EFECE4] pt-4">
                <button
                  type="button"
                  disabled={savingEntry}
                  onClick={handleClearEntryForm}
                  className="rounded-lg border border-[#DCD6C8] bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Clear Form
                </button>
                <button
                  type="button"
                  disabled={savingEntry}
                  onClick={() => void submitEntry(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D7377] bg-[#EEF6F6] px-4 py-2 text-xs font-semibold text-[#0D7377] hover:bg-[#DFF0F0] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {savingEntry ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Save &amp; Enter Next
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2342] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19355F] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {savingEntry ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {savingEntry ? 'Saving...' : 'Save Accession Record'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Register Search, Filters & Table */}
        <section className="overflow-hidden rounded-xl border border-[#E6E1D6] bg-white">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 border-b border-[#E6E1D6] bg-[#FAF8F4] p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search accession no., English/Kannada title, author, DDC, publisher..."
                aria-label="Search accession register"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white py-2 pl-9 pr-3 text-sm text-[#102036] placeholder:text-slate-400 focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by book status"
                className="rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs font-medium text-[#102036] focus:border-[#0D7377] focus:outline-none"
              >
                <option value="All">All Statuses</option>
                {ACCESSION_BOOK_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by category"
                className="rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs font-medium text-[#102036] focus:border-[#0D7377] focus:outline-none"
              >
                <option value="All">All Categories</option>
                {BOOK_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-2.5 py-2">
                <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as SortOption);
                    setCurrentPage(1);
                  }}
                  aria-label="Sort accession records"
                  className="bg-transparent text-xs font-medium text-[#102036] focus:outline-none"
                >
                  <option value="acc-asc">Accession No. (Low → High)</option>
                  <option value="acc-desc">Accession No. (High → Low)</option>
                  <option value="title-asc">Book Name (A → Z)</option>
                  <option value="title-desc">Book Name (Z → A)</option>
                  <option value="author-asc">Author Name (A → Z)</option>
                  <option value="date-desc">Date of Accession (Newest)</option>
                </select>
              </div>

              {useCloudRegister && (
                <button
                  type="button"
                  onClick={() => setCloudRefreshNonce((n) => n + 1)}
                  title="Refresh latest cloud page"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCD6C8] bg-white px-2.5 py-2 text-xs font-medium text-[#0F2342] hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-[#0D7377] ${loadingCloudPage ? 'animate-spin' : ''}`} />
                  Sync
                </button>
              )}
            </div>
          </div>

          {cloudPageError && (
            <div className="border-b border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
              {cloudPageError}
            </div>
          )}

          {/* Loading / Empty State / Table */}
          {useCloudRegister && loadingCloudPage && displayedRecords.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#0D7377]" />
              <p className="text-sm font-medium text-[#0F2342]">
                Loading accession records from shared cloud database...
              </p>
            </div>
          ) : metrics.totalAccessions === 0 && displayedRecords.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] text-[#0D7377]">
                <ClipboardList className="h-6 w-6" />
              </div>
              <h3 className="mt-4 font-serif text-lg font-bold text-[#0F2342]">
                Accession Register is Currently Empty
              </h3>
              <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
                No accession numbers have been entered yet. Start registering St. Dominic&apos;s
                existing physical books using their original accession numbers, or import your
                register from a CSV or Excel sheet.
              </p>
              {canModifyRecords && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEntryPanelOpen(true);
                      window.setTimeout(() => bookTitleInputRef.current?.focus(), 40);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0D7377] px-4 py-2 text-sm font-medium text-white hover:bg-[#0A5C60] whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    Enter First Accession Number
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#DCD6C8] bg-white px-4 py-2 text-sm font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4 text-[#0D7377]" />
                    Import CSV / Excel Register
                  </button>
                </div>
              )}
            </div>
          ) : displayedRecords.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-[#0F2342]">
                No accession records match your current search or filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('All');
                  setCategoryFilter('All');
                  setCurrentPage(1);
                }}
                className="mt-3 text-xs font-semibold text-[#0D7377] hover:underline"
              >
                Reset search &amp; filters
              </button>
            </div>
          ) : (
            <>
              <div className={`overflow-x-auto ${loadingCloudPage ? 'opacity-65' : ''}`}>
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E6E1D6] bg-[#FAF8F4]/80 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <th className="w-40 px-4 py-3">Accession Number</th>
                      <th className="px-4 py-3">Book Name</th>
                      <th className="px-4 py-3">Author Name</th>
                      <th className="w-36 px-4 py-3">Status</th>
                      <th className="w-44 px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {displayedRecords.map((record) => (
                      <tr
                        key={record.id}
                        className="transition-colors hover:bg-[#FAF8F4]/70"
                      >
                        <td className="px-4 py-3 font-mono text-sm font-bold text-[#0F2342] tabular-nums">
                          {record.accessionNumber}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setViewingRecord(record)}
                            className="text-left font-medium text-[#0F2342] hover:text-[#0D7377] hover:underline"
                          >
                            {record.bookTitle}
                          </button>
                          {record.bookTitleKannada && (
                            <p className="mt-0.5 text-xs font-medium text-[#0D7377]">
                              {record.bookTitleKannada}
                            </p>
                          )}
                          {(record.ddc || record.shelfLocation) && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {record.ddc ? `DDC ${record.ddc}` : ''}
                              {record.ddc && record.shelfLocation ? ' · ' : ''}
                              {record.shelfLocation || ''}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <div>{record.authorName}</div>
                          {record.authorNameKannada && (
                            <div className="text-xs text-slate-500">
                              {record.authorNameKannada}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className={STATUS_TEXT_STYLE[record.status]}>
                            {record.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingRecord(record)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E6E1D6] bg-white px-2.5 py-1 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
                              title="View accession details"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#0D7377]" />
                              View
                            </button>
                            {canModifyRecords && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(record)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#E6E1D6] bg-white px-2.5 py-1 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
                                  title="Edit accession record"
                                >
                                  <Edit3 className="h-3.5 w-3.5 text-slate-500" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRequest(record)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-white px-2.5 py-1 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] whitespace-nowrap"
                                  title="Delete accession record"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-col gap-3 border-t border-[#E6E1D6] bg-[#FAF8F4] px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  {useCloudRegister ? (
                    <span className="tabular-nums">
                      Showing{' '}
                      <strong className="text-[#0F2342]">
                        {(currentPage - 1) * pageSize + 1}–
                        {(currentPage - 1) * pageSize + displayedRecords.length}
                      </strong>
                      {!debouncedSearch && statusFilter === 'All' && categoryFilter === 'All' ? (
                        <>
                          {' '}
                          of{' '}
                          <strong className="text-[#0F2342]">
                            {metrics.totalAccessions.toLocaleString()}
                          </strong>{' '}
                          cloud {metrics.totalAccessions === 1 ? 'entry' : 'entries'}
                        </>
                      ) : (
                        <> matching entries (page {currentPage})</>
                      )}
                    </span>
                  ) : (
                    <span className="tabular-nums">
                      Showing{' '}
                      <strong className="text-[#0F2342]">
                        {(safeLocalPage - 1) * pageSize + 1}–
                        {Math.min(safeLocalPage * pageSize, localFilteredRecords.length)}
                      </strong>{' '}
                      of <strong className="text-[#0F2342]">{localFilteredRecords.length}</strong>{' '}
                      {localFilteredRecords.length === 1 ? 'entry' : 'entries'}
                    </span>
                  )}
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    aria-label="Rows per page"
                    className="rounded-md border border-[#DCD6C8] bg-white px-2 py-1 text-xs text-[#0F2342]"
                  >
                    <option value={25}>25 / page</option>
                    <option value={50}>50 / page</option>
                    <option value={100}>100 / page</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPage <= 1 || loadingCloudPage}
                    onClick={handlePreviousPage}
                    className="inline-flex items-center gap-1 rounded-md border border-[#DCD6C8] bg-white px-2.5 py-1 font-medium text-[#0F2342] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </button>
                  <span className="font-mono text-xs text-[#0F2342] tabular-nums">
                    {useCloudRegister
                      ? `Page ${currentPage}`
                      : `Page ${safeLocalPage} / ${totalLocalPages}`}
                  </span>
                  <button
                    type="button"
                    disabled={
                      useCloudRegister
                        ? !hasNextCloudPage || loadingCloudPage
                        : safeLocalPage >= totalLocalPages
                    }
                    onClick={handleNextPage}
                    className="inline-flex items-center gap-1 rounded-md border border-[#DCD6C8] bg-white px-2.5 py-1 font-medium text-[#0F2342] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* VIEW ACCESSION DETAILS MODAL */}
      {viewingRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2342]/45 p-4 backdrop-blur-[1px] print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-accession-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E6E1D6] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] bg-[#FAF8F4] px-6 py-4">
              <div className="min-w-0">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#0D7377] tabular-nums">
                  Accession No. {viewingRecord.accessionNumber}
                  {viewingRecord.version ? ` · v${viewingRecord.version}` : ''}
                </p>
                <h3
                  id="view-accession-title"
                  className="mt-0.5 font-serif text-xl font-bold text-[#0F2342]"
                >
                  {viewingRecord.bookTitle}
                </h3>
                {viewingRecord.bookTitleKannada && (
                  <p className="mt-0.5 text-sm font-medium text-[#0D7377]">
                    {viewingRecord.bookTitleKannada}
                  </p>
                )}
                <p className="mt-0.5 text-sm text-slate-600">
                  {viewingRecord.authorName}
                  {viewingRecord.authorNameKannada ? ` (${viewingRecord.authorNameKannada})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-[#ECE7DC] hover:text-[#0F2342]"
                aria-label="Close accession details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* Core & Classification Grid */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-3.5 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Book Status
                  </p>
                  <p className={`mt-0.5 text-sm ${STATUS_TEXT_STYLE[viewingRecord.status]}`}>
                    {viewingRecord.status}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Physical Condition
                  </p>
                  <p className="mt-0.5 font-medium text-[#0F2342]">{viewingRecord.condition}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Date of Accession
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-medium text-[#0F2342] tabular-nums">
                    {viewingRecord.dateOfAccession}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    DDC Number
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-[#0F2342]">
                    {viewingRecord.ddc || 'Not recorded'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Category
                  </p>
                  <p className="mt-0.5 text-xs text-[#0F2342]">
                    {viewingRecord.category || 'Not recorded'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Shelf Location
                  </p>
                  <p className="mt-0.5 text-xs text-[#0F2342]">
                    {viewingRecord.shelfLocation || 'Not recorded'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Publisher
                  </p>
                  <p className="mt-0.5 text-xs text-[#0F2342]">
                    {viewingRecord.publisher || 'Not recorded'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Edition / Year
                  </p>
                  <p className="mt-0.5 text-xs text-[#0F2342]">
                    {[viewingRecord.edition, viewingRecord.publicationYear]
                      .filter(Boolean)
                      .join(' · ') || 'Not recorded'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    ISBN / Language
                  </p>
                  <p className="mt-0.5 text-xs text-[#0F2342]">
                    {[viewingRecord.isbn, viewingRecord.language].filter(Boolean).join(' · ') ||
                      'Not recorded'}
                  </p>
                </div>
              </div>

              {viewingRecord.notes && (
                <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3 text-xs text-slate-700">
                  <p className="font-semibold text-[#0F2342]">Notes</p>
                  <p className="mt-1">{viewingRecord.notes}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE4] pt-3 text-[11px] text-slate-500">
                <span>
                  Registered: {formatTimestamp(viewingRecord.createdAt)}
                  {viewingRecord.createdByName ? ` by ${viewingRecord.createdByName}` : ''}
                </span>
                <span>
                  Last Updated: {formatTimestamp(viewingRecord.updatedAt)}
                  {viewingRecord.updatedByName ? ` by ${viewingRecord.updatedByName}` : ''}
                </span>
              </div>

              {/* Edit History Section */}
              <div className="border-t border-[#E6E1D6] pt-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F2342]">
                  <History className="h-4 w-4 text-[#0D7377]" />
                  <span>
                    Edit History ({viewingRecordHistory.length})
                    {loadingHistory ? ' · Loading...' : ''}
                  </span>
                </div>
                {viewingRecordHistory.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No modifications recorded since initial accession entry.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    {viewingRecordHistory.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] px-3 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#0F2342]">{h.fieldChanged}</span>
                          <span className="text-[11px] text-slate-500">
                            {h.modifiedBy} · {formatTimestamp(h.changedAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">
                          <span className="line-through text-slate-400">{h.previousValue}</span>
                          <span className="mx-1.5 text-slate-400">→</span>
                          <span className="font-medium text-[#0F2342]">{h.newValue}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E1D6] bg-[#FAF8F4] px-6 py-3.5">
              <button
                type="button"
                onClick={() => {
                  const targetBookId = viewingRecord.bookId;
                  setViewingRecord(null);
                  navigateTo('book-details', { bookId: targetBookId });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs font-medium text-[#0F2342] hover:bg-slate-50 whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#0D7377]" />
                Open Catalogue Book Details
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerPrint('single', viewingRecord)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs font-medium text-[#0F2342] hover:bg-slate-50 whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5 text-slate-500" />
                  Print Slip
                </button>
                {canModifyRecords && (
                  <button
                    type="button"
                    onClick={() => {
                      const rec = viewingRecord;
                      setViewingRecord(null);
                      openEditModal(rec);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2342] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#19355F] whitespace-nowrap"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Record
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT ACCESSION RECORD MODAL */}
      {editingRecord && editForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2342]/45 p-4 backdrop-blur-[1px] print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-accession-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E6E1D6] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] bg-[#FAF8F4] px-6 py-4">
              <div>
                <h3
                  id="edit-accession-title"
                  className="font-serif text-lg font-bold text-[#0F2342]"
                >
                  Edit Accession Record
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Changes are logged in the accession edit history. The accession number is
                  permanently locked.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setEditForm(null);
                }}
                className="rounded-md p-1.5 text-slate-500 hover:bg-[#ECE7DC] hover:text-[#0F2342]"
                aria-label="Close edit modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              {/* Concurrent Edit Conflict Banner */}
              {editConflict && (
                <div className="rounded-lg border border-[#F59E0B] bg-[#FFFBEB] p-4 text-xs text-[#92400E] space-y-2.5">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                    <div>
                      <p className="font-bold text-[#78350F]">
                        Concurrent Edit Detected (Server v{editConflict.serverVersion} vs. Your v
                        {editConflict.clientVersion})
                      </p>
                      <p className="mt-0.5">
                        <strong>{editConflict.updatedByName}</strong> modified Accession No.{' '}
                        {editingRecord.accessionNumber} at {formatTimestamp(editConflict.updatedAt)}{' '}
                        while you had this dialog open. Reload their latest changes to avoid
                        overwriting their work, or force-save yours.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      onClick={() => populateEditFormFromRecord(editConflict.serverRecord)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2342] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#19355F]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Reload Latest Version
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => void saveEditWithOptions(true)}
                      className="rounded-md border border-[#D97706] bg-white px-3 py-1.5 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                    >
                      Force Save My Changes
                    </button>
                  </div>
                </div>
              )}

              {/* Immutable Accession Number */}
              <div className="flex items-center justify-between rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] px-4 py-2.5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Permanent Accession Number (Locked · v{editingLoadedVersion})
                  </p>
                  <p className="font-mono text-lg font-bold text-[#0F2342] tabular-nums">
                    {editingRecord.accessionNumber}
                  </p>
                </div>
                <Lock className="h-4 w-4 text-slate-400" />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#0F2342]">
                    Book Name <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.bookTitle}
                    onChange={(e) =>
                      setEditForm((prev) => (prev ? { ...prev, bookTitle: e.target.value } : prev))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Kannada Book Name (ಕನ್ನಡ ಪುಸ್ತಕದ ಹೆಸರು)
                  </label>
                  <input
                    type="text"
                    value={editForm.bookTitleKannada || ''}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev ? { ...prev, bookTitleKannada: e.target.value } : prev
                      )
                    }
                    placeholder="Optional"
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Kannada Author Name (ಕನ್ನಡ ಲೇಖಕರ ಹೆಸರು)
                  </label>
                  <input
                    type="text"
                    value={editForm.authorNameKannada || ''}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev ? { ...prev, authorNameKannada: e.target.value } : prev
                      )
                    }
                    placeholder="Optional"
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-[#0F2342]">
                      Author Name <span className="text-[#B91C1C]">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEditForm((prev) => (prev ? { ...prev, authorName: 'Unknown' } : prev))
                      }
                      className="text-[11px] font-medium text-[#0D7377] hover:underline"
                    >
                      Set &quot;Unknown&quot;
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={editForm.authorName}
                    onChange={(e) =>
                      setEditForm((prev) => (prev ? { ...prev, authorName: e.target.value } : prev))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">DDC Number</label>
                  <input
                    type="text"
                    value={editForm.ddc || ''}
                    onChange={(e) =>
                      setEditForm((prev) => (prev ? { ...prev, ddc: e.target.value } : prev))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 font-mono text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">Book Category</label>
                  <select
                    value={editForm.category || ''}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev
                          ? { ...prev, category: (e.target.value as BookCategory) || undefined }
                          : prev
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  >
                    <option value="">Not specified</option>
                    {BOOK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">Publisher</label>
                  <input
                    type="text"
                    value={editForm.publisher || ''}
                    onChange={(e) =>
                      setEditForm((prev) => (prev ? { ...prev, publisher: e.target.value } : prev))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">Edition</label>
                  <input
                    type="text"
                    value={editForm.edition || ''}
                    onChange={(e) =>
                      setEditForm((prev) => (prev ? { ...prev, edition: e.target.value } : prev))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Year of Publication
                  </label>
                  <input
                    type="text"
                    value={editForm.publicationYear || ''}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev ? { ...prev, publicationYear: e.target.value } : prev
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 font-mono text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">ISBN</label>
                  <input
                    type="text"
                    value={editForm.isbn || ''}
                    onChange={(e) =>
                      setEditForm((prev) => (prev ? { ...prev, isbn: e.target.value } : prev))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 font-mono text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">Language</label>
                  <select
                    value={editForm.language || ''}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev
                          ? { ...prev, language: (e.target.value as BookLanguage) || undefined }
                          : prev
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  >
                    <option value="">Not specified</option>
                    {BOOK_LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">Shelf Location</label>
                  <input
                    type="text"
                    value={editForm.shelfLocation || ''}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev ? { ...prev, shelfLocation: e.target.value } : prev
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Date of Accession
                  </label>
                  <input
                    type="date"
                    value={editForm.dateOfAccession}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev ? { ...prev, dateOfAccession: e.target.value } : prev
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Physical Condition
                  </label>
                  <select
                    value={editForm.condition}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev
                          ? { ...prev, condition: e.target.value as AccessionCondition }
                          : prev
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  >
                    {ACCESSION_CONDITIONS.map((cond) => (
                      <option key={cond} value={cond}>
                        {cond}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">Book Status</label>
                  <select
                    disabled={editingHasActiveLoan}
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev
                          ? { ...prev, status: e.target.value as AccessionBookStatus }
                          : prev
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none disabled:bg-[#FAF8F4] disabled:text-slate-500"
                  >
                    {ACCESSION_BOOK_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  {editingHasActiveLoan && (
                    <p className="mt-1 text-[11px] text-[#B45309]">
                      Status locked to Issued while an active loan exists in Issue &amp; Return.
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600">Notes</label>
                  <textarea
                    rows={2}
                    value={editForm.notes || ''}
                    onChange={(e) =>
                      setEditForm((prev) => (prev ? { ...prev, notes: e.target.value } : prev))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                  />
                </div>
              </div>

              {editError && (
                <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                  {editError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-[#E6E1D6] pt-4">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => {
                    setEditingRecord(null);
                    setEditForm(null);
                    setEditConflict(null);
                  }}
                  className="rounded-lg border border-[#DCD6C8] bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7377] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A5C60] disabled:opacity-50 whitespace-nowrap"
                >
                  {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINT REGISTER OPTIONS MODAL */}
      {printModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2342]/45 p-4 backdrop-blur-[1px] print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="print-register-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E6E1D6] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="print-register-title"
                  className="font-serif text-lg font-bold text-[#0F2342]"
                >
                  Print Accession Register
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Formatted in a clean school-library register layout ready for printing or PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrintModalOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close print options"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E6E1D6] p-3 hover:bg-[#FAF8F4]">
                <input
                  type="radio"
                  name="printMode"
                  checked={printMode === 'all'}
                  onChange={() => setPrintMode('all')}
                  className="mt-0.5 text-[#0D7377]"
                />
                <div className="text-xs">
                  <p className="font-semibold text-[#0F2342]">Complete Accession Register</p>
                  <p className="mt-0.5 text-slate-500">
                    All {printSourceRecords.length.toLocaleString()} registered entries sorted
                    sequentially by accession number.
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E6E1D6] p-3 hover:bg-[#FAF8F4]">
                <input
                  type="radio"
                  name="printMode"
                  checked={printMode === 'range'}
                  onChange={() => setPrintMode('range')}
                  className="mt-0.5 text-[#0D7377]"
                />
                <div className="w-full text-xs">
                  <p className="font-semibold text-[#0F2342]">Selected Accession Number Range</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[11px] text-slate-500">From Acc. No.</span>
                      <input
                        type="number"
                        min={1}
                        value={printRangeFrom}
                        onFocus={() => setPrintMode('range')}
                        onChange={(e) => {
                          setPrintMode('range');
                          setPrintRangeFrom(e.target.value);
                        }}
                        className="mt-0.5 w-full rounded-md border border-[#DCD6C8] px-2.5 py-1 font-mono text-xs text-[#0F2342]"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">To Acc. No.</span>
                      <input
                        type="number"
                        min={1}
                        value={printRangeTo}
                        onFocus={() => setPrintMode('range')}
                        onChange={(e) => {
                          setPrintMode('range');
                          setPrintRangeTo(e.target.value);
                        }}
                        className="mt-0.5 w-full rounded-md border border-[#DCD6C8] px-2.5 py-1 font-mono text-xs text-[#0F2342]"
                      />
                    </div>
                  </div>
                  {printMode === 'range' && (
                    <p className="mt-1.5 text-[11px] text-[#0D7377]">
                      {printableRangeRecords.length}{' '}
                      {printableRangeRecords.length === 1 ? 'entry' : 'entries'} in selected range.
                    </p>
                  )}
                </div>
              </label>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPrintModalOpen(false)}
                className="rounded-lg border border-[#DCD6C8] bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={printableRangeRecords.length === 0}
                onClick={() => triggerPrint(printMode)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2342] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19355F] disabled:opacity-45"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV / EXCEL IMPORT MODAL */}
      <AccessionImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImportComplete={() => {
          if (useCloudRegister) {
            setCloudRefreshNonce((n) => n + 1);
          }
        }}
      />

      {/* PRINT-ONLY FORMAL SCHOOL REGISTER LAYOUT */}
      <div className="print-accession-register hidden print:block">
        <div className="border-b-2 border-[#0F2342] pb-3 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#0F2342]">
            St. Dominic&apos;s School · Bantwal, Karnataka
          </p>
          <h1 className="mt-1 font-serif text-xl font-bold text-[#0F2342]">
            {printMode === 'single' && printSingleRecord
              ? `Library Accession Slip — Acc. No. ${printSingleRecord.accessionNumber}`
              : 'Official Library Accession Register'}
          </h1>
          <p className="mt-1 text-xs text-slate-700">
            Printed on {todayIsoDate()} ·{' '}
            {printMode === 'range'
              ? `Range: Accession No. ${printRangeFrom} to ${printRangeTo} (${printableRangeRecords.length} entries)`
              : printMode === 'single' && printSingleRecord
              ? `Individual Record`
              : `Complete Register (${printableRangeRecords.length} entries)`}
          </p>
        </div>

        {printMode === 'single' && printSingleRecord ? (
          <div className="mt-5 space-y-4">
            <table className="w-full border-collapse border border-slate-400 text-xs">
              <tbody>
                <tr>
                  <th className="w-44 border border-slate-400 bg-slate-100 px-3 py-2 text-left font-semibold">
                    Accession Number
                  </th>
                  <td className="border border-slate-400 px-3 py-2 font-mono text-sm font-bold">
                    {printSingleRecord.accessionNumber}
                  </td>
                </tr>
                <tr>
                  <th className="border border-slate-400 bg-slate-100 px-3 py-2 text-left font-semibold">
                    Book Name
                  </th>
                  <td className="border border-slate-400 px-3 py-2 font-semibold">
                    {printSingleRecord.bookTitle}
                  </td>
                </tr>
                <tr>
                  <th className="border border-slate-400 bg-slate-100 px-3 py-2 text-left font-semibold">
                    Author Name
                  </th>
                  <td className="border border-slate-400 px-3 py-2">
                    {printSingleRecord.authorName}
                  </td>
                </tr>
                <tr>
                  <th className="border border-slate-400 bg-slate-100 px-3 py-2 text-left font-semibold">
                    DDC / Category
                  </th>
                  <td className="border border-slate-400 px-3 py-2">
                    {[printSingleRecord.ddc, printSingleRecord.category]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                </tr>
                <tr>
                  <th className="border border-slate-400 bg-slate-100 px-3 py-2 text-left font-semibold">
                    Publisher / Edition / Year
                  </th>
                  <td className="border border-slate-400 px-3 py-2">
                    {[
                      printSingleRecord.publisher,
                      printSingleRecord.edition,
                      printSingleRecord.publicationYear,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                </tr>
                <tr>
                  <th className="border border-slate-400 bg-slate-100 px-3 py-2 text-left font-semibold">
                    ISBN / Language
                  </th>
                  <td className="border border-slate-400 px-3 py-2">
                    {[printSingleRecord.isbn, printSingleRecord.language]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                </tr>
                <tr>
                  <th className="border border-slate-400 bg-slate-100 px-3 py-2 text-left font-semibold">
                    Shelf Location / Condition
                  </th>
                  <td className="border border-slate-400 px-3 py-2">
                    {[printSingleRecord.shelfLocation, printSingleRecord.condition]
                      .filter(Boolean)
                      .join(' · ')}
                  </td>
                </tr>
                <tr>
                  <th className="border border-slate-400 bg-slate-100 px-3 py-2 text-left font-semibold">
                    Date of Accession / Status
                  </th>
                  <td className="border border-slate-400 px-3 py-2">
                    {printSingleRecord.dateOfAccession} · {printSingleRecord.status}
                  </td>
                </tr>
                {printSingleRecord.notes && (
                  <tr>
                    <th className="border border-slate-400 bg-slate-100 px-3 py-2 text-left font-semibold">
                      Notes
                    </th>
                    <td className="border border-slate-400 px-3 py-2">
                      {printSingleRecord.notes}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <table className="mt-4 w-full border-collapse border border-slate-400 text-xs">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="border border-slate-400 px-2.5 py-2 font-semibold">Acc. No.</th>
                <th className="border border-slate-400 px-2.5 py-2 font-semibold">Book Name</th>
                <th className="border border-slate-400 px-2.5 py-2 font-semibold">Author Name</th>
                <th className="border border-slate-400 px-2.5 py-2 font-semibold">DDC</th>
                <th className="border border-slate-400 px-2.5 py-2 font-semibold">Date</th>
                <th className="border border-slate-400 px-2.5 py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {printableRangeRecords.map((r) => (
                <tr key={r.id}>
                  <td className="border border-slate-400 px-2.5 py-1.5 font-mono font-semibold tabular-nums">
                    {r.accessionNumber}
                  </td>
                  <td className="border border-slate-400 px-2.5 py-1.5">{r.bookTitle}</td>
                  <td className="border border-slate-400 px-2.5 py-1.5">{r.authorName}</td>
                  <td className="border border-slate-400 px-2.5 py-1.5 font-mono">
                    {r.ddc || '—'}
                  </td>
                  <td className="border border-slate-400 px-2.5 py-1.5 font-mono tabular-nums">
                    {r.dateOfAccession}
                  </td>
                  <td className="border border-slate-400 px-2.5 py-1.5">{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="mt-10 flex items-end justify-between text-xs text-slate-700">
          <div>
            <div className="w-44 border-t border-slate-500 pt-1">Librarian Signature</div>
          </div>
          <div>
            <div className="w-44 border-t border-slate-500 pt-1 text-right">
              Principal / Headmaster
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
