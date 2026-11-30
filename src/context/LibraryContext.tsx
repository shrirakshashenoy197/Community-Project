import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createEmptyLibraryState } from '../data/demoData';
import {
  markAllCatalogueMigrationsCompleted,
  resetLibraryToInitialState,
  runInitialCatalogueMigration,
} from '../services/libraryInitService';
import {
  ActivityLogItem,
  AuthorVerificationStatus,
  BookAvailabilitySummary,
  BookCategory,
  BookEditHistoryEntry,
  BookLanguage,
  BookTitle,
  CopyCondition,
  DdcVerificationStatus,
  ExchangeRequest,
  ExchangeStatus,
  ExchangeType,
  IssueTransaction,
  LibraryState,
  NavPage,
  PhysicalCopy,
  RecentEditUndoSnapshot,
  StudentMember,
  VerificationStatus,
} from '../types/library';
import { ImportedRowPreview, normalizeTitleKey } from '../utils/csvImporter';
import {
  loadDemoAdminFlag,
  loadLibraryState,
  saveDemoAdminFlag,
  saveLibraryState,
} from '../utils/storage';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export interface AddBookPayload {
  bookNumber?: number;
  title: string;
  author: string;
  ddc: string;
  category: BookCategory;
  language?: BookLanguage;
  publisher?: string;
  series?: string;
  setName?: string;
  volumeNumber?: string;
  volumeSubtitle?: string;
  localShelfLabel?: string;
  copyCountVerified: boolean;
  initialCopiesCount: number;
  accessionNumbers: string[];
  verificationStatus: VerificationStatus;
  notes?: string;
}

export interface EditBookDetailsPayload {
  title: string;
  author: string;
  coAuthors: string;
  editor: string;
  illustrator: string;
  translator: string;
  ddc: string;
  category: BookCategory;
  language: BookLanguage;
  publisher: string;
  series: string;
  isbn: string;
  edition: string;
  publicationYear: string;
  volumeNumber: string;
  setName: string;
  localShelfLabel: string;
  accessionNumbersInput: string;
  physicalCopiesCount: number | null;
  availabilityStatus: 'Available' | 'Unavailable' | 'Availability not verified';
  verificationStatus: VerificationStatus;
  authorVerificationStatus: AuthorVerificationStatus;
  ddcVerificationStatus: DdcVerificationStatus;
  researchNotes?: string;
  notes?: string;
}

export interface IssueBookPayload {
  bookId: number;
  copyId?: string;
  studentId: string;
  issueDate: string;
  dueDate: string;
  notes?: string;
}

export interface SubmitExchangePayload {
  type: ExchangeType;
  bookTitle: string;
  author?: string;
  category: BookCategory;
  offeredInReturn?: string;
  contributorName: string;
  contributorGrade: string;
  condition: 'Like New' | 'Good' | 'Fair' | 'Worn';
}

export function validateDdcNumber(rawDdc: string): { valid: boolean; error?: string } {
  const trimmed = rawDdc.trim();
  if (!trimmed) return { valid: true };
  if (!/^\d{1,3}(\.\d+)?$/.test(trimmed)) {
    return {
      valid: false,
      error:
        'Enter a valid DDC number (e.g. 030, 500, 610.3, or 894.814), or leave blank if unknown.',
    };
  }
  return { valid: true };
}

interface LibraryContextValue {
  state: LibraryState;
  activePage: NavPage;
  selectedBookId: number | null;
  catalogueSearch: string;
  setCatalogueSearch: (val: string) => void;
  catalogueVerificationFilter: string;
  setCatalogueVerificationFilter: (val: string) => void;
  navigateTo: (
    page: NavPage,
    options?: { bookId?: number; search?: string; verificationFilter?: string }
  ) => void;
  isDemoAdmin: boolean;
  setDemoAdmin: (enabled: boolean) => void;
  hasDemoRecords: boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
  confirmRequest: ConfirmRequest | null;
  requestConfirm: (req: ConfirmRequest) => void;
  closeConfirm: () => void;
  recentUndoSnapshot: RecentEditUndoSnapshot | null;
  undoLastEdit: () => boolean;
  dismissUndo: () => void;
  getBookAvailability: (bookId: number) => BookAvailabilitySummary;
  isTransactionOverdue: (tx: IssueTransaction) => boolean;
  addBook: (payload: AddBookPayload) => BookTitle | null;
  updateBook: (bookId: number, updates: Partial<Omit<BookTitle, 'id'>>) => void;
  editBookDetails: (
    bookId: number,
    payload: EditBookDetailsPayload
  ) => { ok: boolean; error?: string };
  bulkUpdateBooks: (
    bookIds: number[],
    updates: { category?: BookCategory; verificationStatus?: VerificationStatus }
  ) => number;
  updateBookCategory: (bookId: number, category: BookCategory) => void;
  deleteBook: (bookId: number) => boolean;
  addPhysicalCopy: (bookId: number, accessionNumber: string, condition: CopyCondition) => void;
  verifyBookCopiesAvailable: (bookId: number) => void;
  deletePhysicalCopy: (copyId: string) => boolean;
  importCatalogueRecords: (
    previews: ImportedRowPreview[],
    fileName: string,
    clearExistingDemo: boolean
  ) => { imported: number; mergedCopies: number };
  addStudent: (payload: { name: string; grade: string; contact?: string; customId?: string }) => StudentMember | null;
  updateStudent: (studentId: string, updates: Partial<Omit<StudentMember, 'id'>>) => void;
  issueBook: (payload: IssueBookPayload) => boolean;
  returnBook: (transactionId: string, returnDate: string) => boolean;
  submitExchangeRequest: (payload: SubmitExchangePayload) => ExchangeRequest;
  updateExchangeStatus: (exchangeId: string, status: ExchangeStatus, librarianNote?: string) => void;
  clearAllData: () => void;
  restoreDemoData: () => void;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

function todayIso(): string {
  return new Date().toISOString().split('T')[0];
}

function makeActivity(
  type: ActivityLogItem['type'],
  description: string
): ActivityLogItem {
  return {
    id: `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    type,
    description,
  };
}

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<LibraryState>(() => loadLibraryState());
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [selectedBookId, setSelectedBookId] = useState<number | null>(() => {
    const loaded = loadLibraryState();
    return loaded.books.length > 0 ? loaded.books[0].id : null;
  });
  const [catalogueSearch, setCatalogueSearch] = useState('');
  const [catalogueVerificationFilter, setCatalogueVerificationFilter] = useState<string>('All');
  const [isDemoAdmin, setIsDemoAdminState] = useState<boolean>(() => loadDemoAdminFlag());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [recentUndoSnapshot, setRecentUndoSnapshot] = useState<RecentEditUndoSnapshot | null>(null);

  // One-time migration on initial load: populates localStorage with verified shelf records
  useEffect(() => {
    const { state: migratedState, migrated } = runInitialCatalogueMigration(state);
    if (migrated) {
      setState(migratedState);
      saveLibraryState(migratedState);
      setSelectedBookId((prev) => prev ?? migratedState.books[0]?.id ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    saveLibraryState(state);
  }, [state]);

  const setDemoAdmin = (enabled: boolean) => {
    setIsDemoAdminState(enabled);
    saveDemoAdminFlag(enabled);
    notify(
      'info',
      enabled
        ? 'Librarian / Admin mode enabled for this browser session.'
        : 'Returned to Student / Reader view.'
    );
  };

  const notify = (type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const requestConfirm = (req: ConfirmRequest) => {
    setConfirmRequest(req);
  };

  const closeConfirm = () => {
    setConfirmRequest(null);
  };

  const navigateTo = (
    page: NavPage,
    options?: { bookId?: number; search?: string; verificationFilter?: string }
  ) => {
    if (options?.bookId !== undefined) {
      setSelectedBookId(options.bookId);
    }
    if (options?.search !== undefined) {
      setCatalogueSearch(options.search);
    }
    if (options?.verificationFilter !== undefined) {
      setCatalogueVerificationFilter(options.verificationFilter);
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasDemoRecords = useMemo(
    () =>
      state.books.some((b) => b.isDemo) ||
      state.students.some((s) => s.isDemo) ||
      state.exchanges.some((e) => e.isDemo),
    [state.books, state.students, state.exchanges]
  );

  const getBookAvailability = (bookId: number): BookAvailabilitySummary => {
    const book = state.books.find((b) => b.id === bookId);
    const bookCopies = state.copies.filter((c) => c.bookId === bookId);
    const accessionNumbers = bookCopies
      .map((c) => c.accessionNumber)
      .filter((a) => a.trim().length > 0);

    if (!book || !book.copyCountVerified) {
      return {
        totalCopies: null,
        trackedCopyRecords: bookCopies.length,
        availableCopies: 0,
        issuedCopies: 0,
        damagedCopies: 0,
        statusLabel: 'Availability not verified',
        accessionNumbers,
      };
    }

    const availableCopies = bookCopies.filter((c) => c.status === 'Available').length;
    const issuedCopies = bookCopies.filter((c) => c.status === 'Issued').length;
    const damagedCopies = bookCopies.filter((c) => c.status === 'Missing / Repair').length;

    let statusLabel: BookAvailabilitySummary['statusLabel'] = 'Unavailable';
    if (availableCopies > 0) {
      statusLabel = 'Available';
    } else if (issuedCopies > 0) {
      statusLabel = 'All Copies Issued';
    }

    return {
      totalCopies: bookCopies.length,
      trackedCopyRecords: bookCopies.length,
      availableCopies,
      issuedCopies,
      damagedCopies,
      statusLabel,
      accessionNumbers,
    };
  };

  const isTransactionOverdue = (tx: IssueTransaction): boolean => {
    if (tx.status !== 'Issued') return false;
    return tx.dueDate < todayIso();
  };

  const addBook = (payload: AddBookPayload): BookTitle | null => {
    const cleanTitle = payload.title.trim();
    if (!cleanTitle) {
      notify('error', 'Book title is required.');
      return null;
    }

    const nextId =
      state.books.length > 0
        ? Math.max(...state.books.map((b) => b.id)) + 1
        : 1;

    const detectedLanguage: BookLanguage =
      payload.language ||
      (/[\u0C80-\u0CFF]/.test(cleanTitle) || payload.category === 'Kannada Books'
        ? 'Kannada'
        : 'English');

    const newBook: BookTitle = {
      id: nextId,
      bookNumber: payload.bookNumber,
      title: cleanTitle,
      author: payload.author.trim(),
      ddc: payload.ddc.trim(),
      category: payload.category,
      language: detectedLanguage,
      publisher: payload.publisher?.trim() || undefined,
      series: payload.series?.trim() || undefined,
      setName: payload.setName?.trim() || undefined,
      volumeNumber: payload.volumeNumber?.trim() || undefined,
      volumeSubtitle: payload.volumeSubtitle?.trim() || undefined,
      localShelfLabel: payload.localShelfLabel?.trim() || undefined,
      sourceEntriesCount: 1,
      copyCountVerified: payload.copyCountVerified,
      copyVerificationNote: payload.copyCountVerified
        ? undefined
        : 'Copy count needs verification',
      verificationStatus: payload.verificationStatus,
      notes: payload.notes?.trim() || undefined,
      addedAt: todayIso(),
      isDemo: false,
    };

    const newCopies: PhysicalCopy[] = [];
    if (payload.copyCountVerified && payload.initialCopiesCount > 0) {
      for (let i = 0; i < payload.initialCopiesCount; i++) {
        const acc = (payload.accessionNumbers[i] || '').trim();
        newCopies.push({
          id: `COPY-${nextId}-${Date.now()}-${i + 1}`,
          bookId: nextId,
          accessionNumber: acc,
          condition: 'Good',
          status: 'Available',
          isDemo: false,
        });
      }
    }

    setState((prev) => ({
      ...prev,
      books: [newBook, ...prev.books],
      copies: [...prev.copies, ...newCopies],
      activities: [
        makeActivity(
          'CATALOGUE_ADD',
          `Added "${newBook.title}" (Book #${newBook.id}${
            newBook.copyCountVerified
              ? `, ${newCopies.length} verified ${newCopies.length === 1 ? 'copy' : 'copies'}`
              : ', availability not verified'
          })`
        ),
        ...prev.activities,
      ].slice(0, 50),
    }));

    setSelectedBookId(nextId);
    notify('success', `Added "${newBook.title}" to the catalogue as Book #${nextId}.`);
    return newBook;
  };

  const makeEditHistoryEntry = (
    bookId: number,
    bookTitle: string,
    fieldChanged: string,
    previousValue: string,
    newValue: string,
    changeSource: BookEditHistoryEntry['changeSource'] = 'Single Edit'
  ): BookEditHistoryEntry => ({
    id: `EDIT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    bookId,
    bookTitle,
    fieldChanged,
    previousValue: previousValue || 'Not available',
    newValue: newValue || 'Not available',
    changedAt: new Date().toISOString(),
    changeSource,
  });

  const updateBook = (bookId: number, updates: Partial<Omit<BookTitle, 'id'>>) => {
    const target = state.books.find((b) => b.id === bookId);
    if (!target) return;

    const historyEntries: BookEditHistoryEntry[] = [];
    const nextTitle = updates.title !== undefined ? updates.title : target.title;
    if (updates.title !== undefined && updates.title !== target.title) {
      historyEntries.push(makeEditHistoryEntry(bookId, nextTitle, 'Book Title', target.title, updates.title));
    }
    if (updates.author !== undefined && updates.author !== target.author) {
      historyEntries.push(makeEditHistoryEntry(bookId, nextTitle, 'Author Name', target.author, updates.author));
    }
    if (updates.ddc !== undefined && updates.ddc !== target.ddc) {
      historyEntries.push(makeEditHistoryEntry(bookId, nextTitle, 'DDC Classification Number', target.ddc, updates.ddc));
    }
    if (updates.category !== undefined && updates.category !== target.category) {
      historyEntries.push(makeEditHistoryEntry(bookId, nextTitle, 'Category', target.category, updates.category));
    }
    if (updates.language !== undefined && updates.language !== target.language) {
      historyEntries.push(makeEditHistoryEntry(bookId, nextTitle, 'Language', target.language, updates.language));
    }
    if (updates.volumeNumber !== undefined && (updates.volumeNumber || '') !== (target.volumeNumber || '')) {
      historyEntries.push(makeEditHistoryEntry(bookId, nextTitle, 'Volume Number', target.volumeNumber || '', updates.volumeNumber || ''));
    }
    if (updates.setName !== undefined && (updates.setName || '') !== (target.setName || '')) {
      historyEntries.push(makeEditHistoryEntry(bookId, nextTitle, 'Parent Encyclopedia / Set Name', target.setName || '', updates.setName || ''));
    }
    if (updates.verificationStatus !== undefined && updates.verificationStatus !== target.verificationStatus) {
      historyEntries.push(makeEditHistoryEntry(bookId, nextTitle, 'Verification Status', target.verificationStatus, updates.verificationStatus));
    }

    if (historyEntries.length > 0) {
      setRecentUndoSnapshot({
        label: `Edited Book #${bookId} "${target.title}"`,
        previousBooks: state.books,
        previousCopies: state.copies,
        createdAt: new Date().toISOString(),
      });
    }

    setState((prev) => ({
      ...prev,
      books: prev.books.map((b) => (b.id === bookId ? { ...b, ...updates } : b)),
      editHistory: [...historyEntries, ...(prev.editHistory || [])].slice(0, 250),
      activities: [
        makeActivity('CATALOGUE_EDIT', `Updated record for "${nextTitle}" (Book #${bookId})`),
        ...prev.activities,
      ].slice(0, 50),
    }));
    notify('success', `Book #${bookId} updated.`);
  };

  const editBookDetails = (
    bookId: number,
    payload: EditBookDetailsPayload
  ): { ok: boolean; error?: string } => {
    const target = state.books.find((b) => b.id === bookId);
    if (!target) {
      return { ok: false, error: 'Book record not found.' };
    }

    const cleanTitle = payload.title.trim();
    if (!cleanTitle) {
      return { ok: false, error: 'Book title cannot be empty.' };
    }

    const cleanDdc = payload.ddc.trim();
    const ddcCheck = validateDdcNumber(cleanDdc);
    if (!ddcCheck.valid) {
      return { ok: false, error: ddcCheck.error };
    }

    const cleanAuthor = payload.author.trim();
    const cleanCoAuthors = payload.coAuthors.trim();
    const cleanEditor = payload.editor.trim();
    const cleanIllustrator = payload.illustrator.trim();
    const cleanTranslator = payload.translator.trim();
    const cleanPublisher = payload.publisher.trim();
    const cleanSeries = payload.series.trim();
    const cleanIsbn = payload.isbn.trim();
    const cleanEdition = payload.edition.trim();
    const cleanPubYear = payload.publicationYear.trim();
    const cleanVol = payload.volumeNumber.trim();
    const cleanSet = payload.setName.trim();
    const cleanShelf = payload.localShelfLabel.trim();
    const cleanResearchNotes = payload.researchNotes?.trim() || undefined;
    const cleanNotes = payload.notes?.trim() || undefined;

    const existingBookCopies = state.copies.filter((c) => c.bookId === bookId);
    const issuedCopies = existingBookCopies.filter((c) => c.status === 'Issued');
    const nonIssuedCopies = existingBookCopies.filter((c) => c.status !== 'Issued');

    const parsedAccessions = payload.accessionNumbersInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    let nextCopyCountVerified = target.copyCountVerified;
    let nextCopiesForBook: PhysicalCopy[] = existingBookCopies;

    if (payload.availabilityStatus === 'Availability not verified') {
      if (issuedCopies.length > 0) {
        return {
          ok: false,
          error: `Cannot mark availability as "Availability not verified" while ${issuedCopies.length} physical ${issuedCopies.length === 1 ? 'copy is' : 'copies are'} currently issued.`,
        };
      }
      nextCopyCountVerified = false;
      nextCopiesForBook = nonIssuedCopies.map((c, idx) => ({
        ...c,
        accessionNumber: parsedAccessions[idx] ?? c.accessionNumber,
        status: 'Unverified' as const,
      }));
      if (nextCopiesForBook.length === 0 && parsedAccessions.length > 0) {
        nextCopiesForBook = parsedAccessions.map((acc, idx) => ({
          id: `COPY-${bookId}-UNV-${Date.now()}-${idx + 1}`,
          bookId,
          accessionNumber: acc,
          condition: 'Unverified' as const,
          status: 'Unverified' as const,
          sourceNote: 'Entered during catalogue edit (copy verification pending)',
        }));
      }
    } else {
      const desiredCount = Math.max(0, payload.physicalCopiesCount ?? 0);
      if (desiredCount < issuedCopies.length) {
        return {
          ok: false,
          error: `Physical copy count (${desiredCount}) cannot be less than currently issued copies (${issuedCopies.length}).`,
        };
      }
      if (payload.availabilityStatus === 'Available' && desiredCount === 0) {
        return {
          ok: false,
          error: 'At least 1 physical copy is required when availability is marked Available.',
        };
      }

      nextCopyCountVerified = true;
      const targetNonIssuedStatus =
        payload.availabilityStatus === 'Available' ? ('Available' as const) : ('Missing / Repair' as const);
      const nonIssuedNeeded = desiredCount - issuedCopies.length;

      const keptNonIssued = nonIssuedCopies.slice(0, nonIssuedNeeded).map((c) => ({
        ...c,
        condition: c.condition === 'Unverified' ? ('Good' as const) : c.condition,
        status: targetNonIssuedStatus,
      }));

      const addedNonIssued: PhysicalCopy[] = [];
      for (let i = keptNonIssued.length; i < nonIssuedNeeded; i++) {
        addedNonIssued.push({
          id: `COPY-${bookId}-ED-${Date.now()}-${i + 1}`,
          bookId,
          accessionNumber: '',
          condition: 'Good',
          status: targetNonIssuedStatus,
          isDemo: false,
        });
      }

      const combinedNonIssued = [...keptNonIssued, ...addedNonIssued];
      // Assign accession numbers cleanly across copies (issued first if matched, or non-issued slots)
      nextCopiesForBook = [...issuedCopies, ...combinedNonIssued].map((c, idx) => {
        if (parsedAccessions.length === 0) {
          return c.status === 'Issued' ? c : { ...c, accessionNumber: '' };
        }
        return {
          ...c,
          accessionNumber: parsedAccessions[idx] ?? '',
        };
      });
    }

    // Track previous availability & accession summary for change history
    const prevAvail = getBookAvailability(bookId);
    const prevAccStr = prevAvail.accessionNumbers.join(', ');
    const nextAccStr = nextCopiesForBook
      .map((c) => c.accessionNumber)
      .filter(Boolean)
      .join(', ');
    const prevCountStr = target.copyCountVerified
      ? String(existingBookCopies.length)
      : 'Not verified';
    const nextCountStr = nextCopyCountVerified
      ? String(nextCopiesForBook.length)
      : 'Not verified';
    const nextAvailLabel = !nextCopyCountVerified
      ? 'Availability not verified'
      : nextCopiesForBook.some((c) => c.status === 'Available')
      ? 'Available'
      : issuedCopies.length > 0
      ? 'All Copies Issued'
      : 'Unavailable';

    const historyEntries: BookEditHistoryEntry[] = [];
    const recordDiff = (field: string, prevVal: string, newVal: string) => {
      if (prevVal !== newVal) {
        historyEntries.push(makeEditHistoryEntry(bookId, cleanTitle, field, prevVal, newVal));
      }
    };

    recordDiff('Book Title', target.title, cleanTitle);
    recordDiff('Author Name', target.author, cleanAuthor);
    recordDiff('Co-Authors', target.coAuthors || '', cleanCoAuthors);
    recordDiff('Editor', target.editor || '', cleanEditor);
    recordDiff('Illustrator', target.illustrator || '', cleanIllustrator);
    recordDiff('Translator', target.translator || '', cleanTranslator);
    recordDiff('DDC Classification Number', target.ddc, cleanDdc);
    recordDiff('Category', target.category, payload.category);
    recordDiff('Language', target.language, payload.language);
    recordDiff('Publisher', target.publisher || '', cleanPublisher);
    recordDiff('Series', target.series || '', cleanSeries);
    recordDiff('ISBN', target.isbn || '', cleanIsbn);
    recordDiff('Edition', target.edition || '', cleanEdition);
    recordDiff('Publication Year', target.publicationYear || '', cleanPubYear);
    recordDiff('Volume Number', target.volumeNumber || '', cleanVol);
    recordDiff('Parent Encyclopedia / Set Name', target.setName || '', cleanSet);
    recordDiff('Local Shelf Label', target.localShelfLabel || '', cleanShelf);
    recordDiff('Original Accession Number', prevAccStr, nextAccStr);
    recordDiff('Number of Physical Copies', prevCountStr, nextCountStr);
    recordDiff('Availability Status', prevAvail.statusLabel, nextAvailLabel);
    recordDiff(
      'Author Verification Status',
      target.authorVerificationStatus || 'Unidentified',
      payload.authorVerificationStatus
    );
    recordDiff(
      'DDC Verification Status',
      target.ddcVerificationStatus || 'Needs verification',
      payload.ddcVerificationStatus
    );
    recordDiff('Verification Status', target.verificationStatus, payload.verificationStatus);

    if (historyEntries.length > 0) {
      setRecentUndoSnapshot({
        label: `Edited Book #${bookId} "${target.title}"`,
        previousBooks: state.books,
        previousCopies: state.copies,
        createdAt: new Date().toISOString(),
      });
    }

    const ddcChanged = cleanDdc !== target.ddc;
    const nextHasIncompleteTitle =
      cleanTitle.includes('...') || /unreadable title/i.test(cleanTitle);
    const nextRequiresPhysicalInspection =
      payload.verificationStatus === 'Needs physical book check'
        ? true
        : payload.verificationStatus === 'Verified' && !nextHasIncompleteTitle
        ? false
        : target.requiresPhysicalInspection;

    const updatedBook: BookTitle = {
      ...target,
      title: cleanTitle,
      author: cleanAuthor,
      coAuthors: cleanCoAuthors || undefined,
      editor: cleanEditor || undefined,
      illustrator: cleanIllustrator || undefined,
      translator: cleanTranslator || undefined,
      ddc: cleanDdc,
      previousDdc: ddcChanged ? target.ddc : target.previousDdc,
      category: payload.category,
      language: payload.language,
      publisher: cleanPublisher || undefined,
      series: cleanSeries || undefined,
      isbn: cleanIsbn || undefined,
      edition: cleanEdition || undefined,
      publicationYear: cleanPubYear || undefined,
      volumeNumber: cleanVol || undefined,
      setName: cleanSet || undefined,
      localShelfLabel: cleanShelf || undefined,
      copyCountVerified: nextCopyCountVerified,
      copyVerificationNote: nextCopyCountVerified
        ? undefined
        : target.copyVerificationNote || 'Copy count needs verification',
      needsDuplicateReview:
        payload.verificationStatus === 'Verified' ? false : target.needsDuplicateReview,
      verificationStatus: payload.verificationStatus,
      authorVerificationStatus: payload.authorVerificationStatus,
      ddcVerificationStatus: payload.ddcVerificationStatus,
      hasIncompleteTitle: nextHasIncompleteTitle,
      requiresPhysicalInspection: nextRequiresPhysicalInspection,
      researchNotes: cleanResearchNotes,
      notes: cleanNotes,
    };

    setState((prev) => ({
      ...prev,
      books: prev.books.map((b) => (b.id === bookId ? updatedBook : b)),
      copies: [...prev.copies.filter((c) => c.bookId !== bookId), ...nextCopiesForBook],
      editHistory: [...historyEntries, ...(prev.editHistory || [])].slice(0, 250),
      activities: [
        makeActivity(
          'CATALOGUE_EDIT',
          `Edited Book #${bookId} "${cleanTitle}" (${
            historyEntries.length > 0
              ? historyEntries.map((h) => h.fieldChanged).join(', ')
              : 'saved without changes'
          })`
        ),
        ...prev.activities,
      ].slice(0, 50),
    }));

    notify(
      'success',
      historyEntries.length > 0
        ? `Saved ${historyEntries.length} ${historyEntries.length === 1 ? 'change' : 'changes'} for "${cleanTitle}".`
        : `Saved record for "${cleanTitle}".`
    );
    return { ok: true };
  };

  const bulkUpdateBooks = (
    bookIds: number[],
    updates: { category?: BookCategory; verificationStatus?: VerificationStatus }
  ): number => {
    const idSet = new Set(bookIds);
    if (idSet.size === 0 || (!updates.category && !updates.verificationStatus)) {
      return 0;
    }

    const historyEntries: BookEditHistoryEntry[] = [];
    let modifiedCount = 0;

    state.books.forEach((book) => {
      if (!idSet.has(book.id)) return;
      let changed = false;
      if (updates.category && updates.category !== book.category) {
        historyEntries.push(
          makeEditHistoryEntry(
            book.id,
            book.title,
            'Category',
            book.category,
            updates.category,
            'Bulk Edit'
          )
        );
        changed = true;
      }
      if (updates.verificationStatus && updates.verificationStatus !== book.verificationStatus) {
        historyEntries.push(
          makeEditHistoryEntry(
            book.id,
            book.title,
            'Verification Status',
            book.verificationStatus,
            updates.verificationStatus,
            'Bulk Edit'
          )
        );
        changed = true;
      }
      if (changed) modifiedCount++;
    });

    if (modifiedCount === 0) {
      notify('info', 'Selected books already have those values.');
      return 0;
    }

    setRecentUndoSnapshot({
      label: `Bulk edited ${modifiedCount} ${modifiedCount === 1 ? 'book' : 'books'}`,
      previousBooks: state.books,
      previousCopies: state.copies,
      createdAt: new Date().toISOString(),
    });

    setState((prev) => ({
      ...prev,
      books: prev.books.map((book) => {
        if (!idSet.has(book.id)) return book;
        return {
          ...book,
          category: updates.category ?? book.category,
          verificationStatus: updates.verificationStatus ?? book.verificationStatus,
        };
      }),
      editHistory: [...historyEntries, ...(prev.editHistory || [])].slice(0, 250),
      activities: [
        makeActivity(
          'CATALOGUE_EDIT',
          `Bulk updated ${modifiedCount} ${modifiedCount === 1 ? 'record' : 'records'} (${[
            updates.category ? `Category → ${updates.category}` : '',
            updates.verificationStatus ? `Verification → ${updates.verificationStatus}` : '',
          ]
            .filter(Boolean)
            .join(', ')})`
        ),
        ...prev.activities,
      ].slice(0, 50),
    }));

    notify('success', `Bulk updated ${modifiedCount} catalogue ${modifiedCount === 1 ? 'record' : 'records'}.`);
    return modifiedCount;
  };

  const undoLastEdit = (): boolean => {
    if (!recentUndoSnapshot) return false;
    const snap = recentUndoSnapshot;

    // Build concise undo log entries
    const prevBookMap = new Map(snap.previousBooks.map((b) => [b.id, b]));
    const undoEntries: BookEditHistoryEntry[] = [];
    state.books.forEach((curr) => {
      const prevBook = prevBookMap.get(curr.id);
      if (!prevBook) return;
      if (prevBook.title !== curr.title) {
        undoEntries.push(makeEditHistoryEntry(curr.id, prevBook.title, 'Book Title', curr.title, prevBook.title, 'Undo'));
      }
      if (prevBook.author !== curr.author) {
        undoEntries.push(makeEditHistoryEntry(curr.id, prevBook.title, 'Author Name', curr.author, prevBook.author, 'Undo'));
      }
      if (prevBook.ddc !== curr.ddc) {
        undoEntries.push(makeEditHistoryEntry(curr.id, prevBook.title, 'DDC Classification Number', curr.ddc, prevBook.ddc, 'Undo'));
      }
      if (prevBook.category !== curr.category) {
        undoEntries.push(makeEditHistoryEntry(curr.id, prevBook.title, 'Category', curr.category, prevBook.category, 'Undo'));
      }
      if (prevBook.verificationStatus !== curr.verificationStatus) {
        undoEntries.push(makeEditHistoryEntry(curr.id, prevBook.title, 'Verification Status', curr.verificationStatus, prevBook.verificationStatus, 'Undo'));
      }
    });

    setState((prev) => ({
      ...prev,
      books: snap.previousBooks,
      copies: snap.previousCopies,
      editHistory: [...undoEntries, ...(prev.editHistory || [])].slice(0, 250),
      activities: [
        makeActivity('CATALOGUE_EDIT', `Undid recent edit: ${snap.label}`),
        ...prev.activities,
      ].slice(0, 50),
    }));
    setRecentUndoSnapshot(null);
    notify('info', `Reverted: ${snap.label}`);
    return true;
  };

  const dismissUndo = () => setRecentUndoSnapshot(null);

  const updateBookCategory = (bookId: number, category: BookCategory) => {
    const target = state.books.find((b) => b.id === bookId);
    if (!target || target.category === category) return;

    const entry = makeEditHistoryEntry(bookId, target.title, 'Category', target.category, category);
    setRecentUndoSnapshot({
      label: `Changed category for "${target.title}"`,
      previousBooks: state.books,
      previousCopies: state.copies,
      createdAt: new Date().toISOString(),
    });

    setState((prev) => ({
      ...prev,
      books: prev.books.map((b) => (b.id === bookId ? { ...b, category } : b)),
      editHistory: [entry, ...(prev.editHistory || [])].slice(0, 250),
      activities: [
        makeActivity('CATALOGUE_EDIT', `Changed category of "${target.title}" to ${category}`),
        ...prev.activities,
      ].slice(0, 50),
    }));
    notify('success', `Category updated to ${category}.`);
  };

  const deleteBook = (bookId: number): boolean => {
    const activeTx = state.transactions.some(
      (t) => t.bookId === bookId && t.status === 'Issued'
    );
    if (activeTx) {
      notify(
        'error',
        'Cannot delete this book while a physical copy is currently issued. Record the return first.'
      );
      return false;
    }

    const target = state.books.find((b) => b.id === bookId);
    setState((prev) => ({
      ...prev,
      books: prev.books.filter((b) => b.id !== bookId),
      copies: prev.copies.filter((c) => c.bookId !== bookId),
      activities: [
        makeActivity(
          'CATALOGUE_EDIT',
          `Removed "${target?.title || `Book #${bookId}`}" from catalogue`
        ),
        ...prev.activities,
      ].slice(0, 50),
    }));

    if (selectedBookId === bookId) {
      setSelectedBookId(null);
    }
    notify('success', `Deleted "${target?.title || `Book #${bookId}`}".`);
    return true;
  };

  const addPhysicalCopy = (
    bookId: number,
    accessionNumber: string,
    condition: CopyCondition
  ) => {
    const cleanAcc = accessionNumber.trim();
    if (cleanAcc) {
      const duplicateAcc = state.copies.find(
        (c) => c.accessionNumber.trim().toLowerCase() === cleanAcc.toLowerCase()
      );
      if (duplicateAcc) {
        notify('error', `Accession number "${cleanAcc}" is already assigned to another copy.`);
        return;
      }
    }

    const newCopy: PhysicalCopy = {
      id: `COPY-${bookId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      bookId,
      accessionNumber: cleanAcc,
      condition,
      status: 'Available',
      isDemo: false,
    };

    setState((prev) => ({
      ...prev,
      books: prev.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              copyCountVerified: true,
              copyVerificationNote: undefined,
            }
          : b
      ),
      copies: [
        ...prev.copies.map((c) =>
          c.bookId === bookId && c.status === 'Unverified'
            ? { ...c, status: 'Available' as const, condition: 'Good' as const }
            : c
        ),
        newCopy,
      ],
      activities: [
        makeActivity(
          'CATALOGUE_EDIT',
          `Verified & registered physical copy ${cleanAcc || '(unnumbered)'} for Book #${bookId}`
        ),
        ...prev.activities,
      ].slice(0, 50),
    }));
    notify('success', 'Physical copy registered and marked available.');
  };

  const verifyBookCopiesAvailable = (bookId: number) => {
    const targetBook = state.books.find((b) => b.id === bookId);
    if (!targetBook) return;

    setState((prev) => {
      const existingCopies = prev.copies.filter((c) => c.bookId === bookId);
      const updatedCopies =
        existingCopies.length > 0
          ? prev.copies.map((c) =>
              c.bookId === bookId && c.status === 'Unverified'
                ? { ...c, status: 'Available' as const, condition: 'Good' as const }
                : c
            )
          : [
              ...prev.copies,
              {
                id: `COPY-${bookId}-${Date.now()}`,
                bookId,
                accessionNumber: '',
                condition: 'Good' as const,
                status: 'Available' as const,
                sourceNote: 'Confirmed on physical shelf',
              },
            ];

      return {
        ...prev,
        books: prev.books.map((b) =>
          b.id === bookId
            ? {
                ...b,
                copyCountVerified: true,
                copyVerificationNote: undefined,
                needsDuplicateReview: false,
                verificationStatus:
                  b.author &&
                  b.author !== 'Author to be confirmed' &&
                  b.ddc &&
                  b.verificationStatus !== 'Provisional' &&
                  b.verificationStatus !== 'Title to be confirmed' &&
                  b.verificationStatus !== 'DDC to be confirmed'
                    ? 'Verified'
                    : b.verificationStatus,
              }
            : b
        ),
        copies: updatedCopies,
        activities: [
          makeActivity(
            'CATALOGUE_EDIT',
            `Verified physical shelf availability for "${targetBook.title}" (Book #${bookId})`
          ),
          ...prev.activities,
        ].slice(0, 50),
      };
    });
    notify('success', `Verified physical copy status for "${targetBook.title}".`);
  };

  const deletePhysicalCopy = (copyId: string): boolean => {
    const copy = state.copies.find((c) => c.id === copyId);
    if (!copy) return false;
    if (copy.status === 'Issued') {
      notify('error', 'Cannot remove a physical copy that is currently issued.');
      return false;
    }

    setState((prev) => {
      const remaining = prev.copies.filter((c) => c.id !== copyId);
      const bookStillHasCopies = remaining.some((c) => c.bookId === copy.bookId);
      return {
        ...prev,
        copies: remaining,
        books: prev.books.map((b) =>
          b.id === copy.bookId && !bookStillHasCopies
            ? {
                ...b,
                copyCountVerified: false,
                copyVerificationNote: 'Copy count needs verification',
              }
            : b
        ),
      };
    });
    notify('success', 'Physical copy removed.');
    return true;
  };

  const importCatalogueRecords = (
    previews: ImportedRowPreview[],
    fileName: string,
    clearExistingDemo: boolean
  ): { imported: number; mergedCopies: number } => {
    let importedCount = 0;
    let mergedCopiesCount = 0;

    setState((prev) => {
      const baseBooks = clearExistingDemo
        ? prev.books.filter((b) => !b.isDemo)
        : [...prev.books];
      const baseCopies = clearExistingDemo
        ? prev.copies.filter((c) => !c.isDemo)
        : [...prev.copies];
      const baseStudents = clearExistingDemo
        ? prev.students.filter((s) => !s.isDemo)
        : [...prev.students];
      const baseTransactions = clearExistingDemo
        ? prev.transactions.filter((t) => !t.isDemo)
        : [...prev.transactions];
      const baseExchanges = clearExistingDemo
        ? prev.exchanges.filter((e) => !e.isDemo)
        : [...prev.exchanges];

      let nextId =
        baseBooks.length > 0 ? Math.max(...baseBooks.map((b) => b.id)) + 1 : 1;

      const titleToBookId = new Map<string, number>();
      baseBooks.forEach((b) => titleToBookId.set(normalizeTitleKey(b.title), b.id));

      const addedBooks: BookTitle[] = [];
      const addedCopies: PhysicalCopy[] = [];
      const today = todayIso();

      for (const row of previews) {
        if (row.action === 'IMPORT') {
          const bookId = nextId++;
          const copyCountVerified = row.explicitCopies !== null && row.explicitCopies > 0;
          const language: BookLanguage =
            /[\u0C80-\u0CFF]/.test(row.rawTitle) || row.category === 'Kannada Books'
              ? 'Kannada'
              : 'English';

          const book: BookTitle = {
            id: bookId,
            bookNumber: row.bookNumber,
            title: row.rawTitle,
            author: row.author,
            ddc: row.ddc,
            category: row.category,
            language,
            publisher: row.publisher || undefined,
            series: row.series || undefined,
            sourceEntriesCount: 1,
            copyCountVerified,
            copyVerificationNote: copyCountVerified
              ? undefined
              : 'Copy count needs verification',
            verificationStatus: row.verificationStatus,
            notes: row.notes || `Imported from ${fileName}`,
            addedAt: today,
            isDemo: false,
          };
          addedBooks.push(book);
          titleToBookId.set(normalizeTitleKey(row.rawTitle), bookId);
          importedCount++;

          if (copyCountVerified && row.explicitCopies) {
            for (let i = 0; i < row.explicitCopies; i++) {
              addedCopies.push({
                id: `COPY-${bookId}-IMP-${Date.now()}-${i + 1}`,
                bookId,
                accessionNumber: i === 0 ? row.accessionNumber : '',
                condition: 'Unverified',
                status: 'Available',
                isDemo: false,
              });
            }
          }
        } else if (row.action === 'MERGE_COPY') {
          const targetId = titleToBookId.get(normalizeTitleKey(row.rawTitle));
          if (targetId !== undefined) {
            const count = row.explicitCopies && row.explicitCopies > 0 ? row.explicitCopies : 1;
            for (let i = 0; i < count; i++) {
              addedCopies.push({
                id: `COPY-${targetId}-MRG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                bookId: targetId,
                accessionNumber: i === 0 ? row.accessionNumber : '',
                condition: 'Unverified',
                status: 'Available',
                isDemo: false,
              });
              mergedCopiesCount++;
            }
            const inAdded = addedBooks.find((b) => b.id === targetId);
            if (inAdded) {
              inAdded.copyCountVerified = true;
              inAdded.sourceEntriesCount += 1;
            } else {
              const idx = baseBooks.findIndex((b) => b.id === targetId);
              if (idx >= 0) {
                baseBooks[idx] = {
                  ...baseBooks[idx],
                  copyCountVerified: true,
                  sourceEntriesCount: baseBooks[idx].sourceEntriesCount + 1,
                };
              }
            }
          }
        }
      }

      const finalBooks = [...addedBooks.reverse(), ...baseBooks];
      if (finalBooks.length > 0 && selectedBookId === null) {
        setSelectedBookId(finalBooks[0].id);
      }

      return {
        ...prev,
        books: finalBooks,
        copies: [...baseCopies, ...addedCopies],
        students: baseStudents,
        transactions: baseTransactions,
        exchanges: baseExchanges,
        lastImportedFileName: fileName,
        lastImportedAt: new Date().toISOString(),
        activities: [
          makeActivity(
            'CATALOGUE_IMPORT',
            `Imported ${importedCount} unique titles and ${addedCopies.length} verified physical copies from "${fileName}"`
          ),
          ...prev.activities,
        ].slice(0, 50),
      };
    });

    notify(
      'success',
      `Imported ${importedCount} unique titles (${mergedCopiesCount} additional copies merged).`
    );
    return { imported: importedCount, mergedCopies: mergedCopiesCount };
  };

  const addStudent = (payload: {
    name: string;
    grade: string;
    contact?: string;
    customId?: string;
  }): StudentMember | null => {
    const cleanName = payload.name.trim();
    const cleanGrade = payload.grade.trim();
    if (!cleanName || !cleanGrade) {
      notify('error', 'Student name and class/grade are required.');
      return null;
    }

    const customId = payload.customId?.trim();
    if (customId && state.students.some((s) => s.id.toLowerCase() === customId.toLowerCase())) {
      notify('error', `Student ID "${customId}" is already registered.`);
      return null;
    }

    const numericMax = state.students.reduce((max, s) => {
      const m = s.id.match(/(\d+)$/);
      return m ? Math.max(max, parseInt(m[1], 10)) : max;
    }, 0);
    const id = customId || `STU-${String(numericMax + 1).padStart(3, '0')}`;

    const student: StudentMember = {
      id,
      name: cleanName,
      grade: cleanGrade,
      contact: payload.contact?.trim() || '',
      registeredAt: todayIso(),
      isDemo: false,
    };

    setState((prev) => ({
      ...prev,
      students: [student, ...prev.students],
      activities: [
        makeActivity('MEMBER_ADD', `Registered student member ${student.name} (${student.grade})`),
        ...prev.activities,
      ].slice(0, 50),
    }));
    notify('success', `Registered ${student.name} (${student.id}).`);
    return student;
  };

  const updateStudent = (
    studentId: string,
    updates: Partial<Omit<StudentMember, 'id'>>
  ) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === studentId ? { ...s, ...updates } : s)),
    }));
    notify('success', 'Student record updated.');
  };

  const issueBook = (payload: IssueBookPayload): boolean => {
    const book = state.books.find((b) => b.id === payload.bookId);
    const student = state.students.find((s) => s.id === payload.studentId);

    if (!book) {
      notify('error', 'Please select a valid book.');
      return false;
    }
    if (!student) {
      notify('error', 'Please select a registered student.');
      return false;
    }
    if (!book.copyCountVerified) {
      notify(
        'error',
        `"${book.title}" has "Availability not verified". Verify physical shelf availability in Book Details before issuing.`
      );
      return false;
    }

    const availableCopies = state.copies.filter(
      (c) => c.bookId === book.id && c.status === 'Available'
    );
    if (availableCopies.length === 0) {
      notify('error', `No available physical copies remain for "${book.title}".`);
      return false;
    }

    const chosenCopy = payload.copyId
      ? availableCopies.find((c) => c.id === payload.copyId)
      : availableCopies[0];

    if (!chosenCopy) {
      notify('error', 'Selected physical copy is no longer available.');
      return false;
    }

    if (!payload.issueDate || !payload.dueDate) {
      notify('error', 'Issue date and due date are required.');
      return false;
    }
    if (payload.dueDate < payload.issueDate) {
      notify('error', 'Due date cannot be earlier than the issue date.');
      return false;
    }

    const txId = `TXN-${Date.now().toString().slice(-6)}`;
    const newTx: IssueTransaction = {
      id: txId,
      bookId: book.id,
      copyId: chosenCopy.id,
      studentId: student.id,
      issueDate: payload.issueDate,
      dueDate: payload.dueDate,
      status: 'Issued',
      notes: payload.notes?.trim() || undefined,
      isDemo: false,
    };

    setState((prev) => ({
      ...prev,
      copies: prev.copies.map((c) =>
        c.id === chosenCopy.id ? { ...c, status: 'Issued' } : c
      ),
      transactions: [newTx, ...prev.transactions],
      activities: [
        makeActivity(
          'ISSUE',
          `Issued "${book.title}" (${
            chosenCopy.accessionNumber || 'Unnumbered copy'
          }) to ${student.name}`
        ),
        ...prev.activities,
      ].slice(0, 50),
    }));

    notify('success', `Issued "${book.title}" to ${student.name}.`);
    return true;
  };

  const returnBook = (transactionId: string, returnDate: string): boolean => {
    const tx = state.transactions.find((t) => t.id === transactionId);
    if (!tx || tx.status === 'Returned') {
      notify('error', 'Transaction is already returned or invalid.');
      return false;
    }

    const book = state.books.find((b) => b.id === tx.bookId);
    const student = state.students.find((s) => s.id === tx.studentId);

    setState((prev) => ({
      ...prev,
      copies: prev.copies.map((c) =>
        c.id === tx.copyId ? { ...c, status: 'Available' } : c
      ),
      transactions: prev.transactions.map((t) =>
        t.id === transactionId
          ? { ...t, status: 'Returned', returnDate: returnDate || todayIso() }
          : t
      ),
      activities: [
        makeActivity(
          'RETURN',
          `Returned "${book?.title || `Book #${tx.bookId}`}" from ${
            student?.name || tx.studentId
          }`
        ),
        ...prev.activities,
      ].slice(0, 50),
    }));

    notify('success', `Marked "${book?.title || 'book'}" as returned.`);
    return true;
  };

  const submitExchangeRequest = (payload: SubmitExchangePayload): ExchangeRequest => {
    const newReq: ExchangeRequest = {
      id: `EXC-${Date.now().toString().slice(-5)}`,
      type: payload.type,
      bookTitle: payload.bookTitle.trim(),
      author: payload.author?.trim() || '',
      category: payload.category,
      offeredInReturn: payload.offeredInReturn?.trim() || undefined,
      contributorName: payload.contributorName.trim(),
      contributorGrade: payload.contributorGrade.trim(),
      condition: payload.condition,
      status: 'Pending',
      submittedAt: todayIso(),
      isDemo: false,
    };

    setState((prev) => ({
      ...prev,
      exchanges: [newReq, ...prev.exchanges],
      activities: [
        makeActivity(
          'EXCHANGE_UPDATE',
          `New ${newReq.type.toLowerCase()} submission: "${newReq.bookTitle}" by ${newReq.contributorName}`
        ),
        ...prev.activities,
      ].slice(0, 50),
    }));

    notify('success', `${payload.type} request submitted for librarian review.`);
    return newReq;
  };

  const updateExchangeStatus = (
    exchangeId: string,
    status: ExchangeStatus,
    librarianNote?: string
  ) => {
    const target = state.exchanges.find((e) => e.id === exchangeId);
    if (!target) return;

    setState((prev) => ({
      ...prev,
      exchanges: prev.exchanges.map((e) =>
        e.id === exchangeId
          ? {
              ...e,
              status,
              reviewedAt: todayIso(),
              librarianNote: librarianNote !== undefined ? librarianNote : e.librarianNote,
            }
          : e
      ),
      activities: [
        makeActivity(
          'EXCHANGE_UPDATE',
          `${target.type} request "${target.bookTitle}" marked as ${status}`
        ),
        ...prev.activities,
      ].slice(0, 50),
    }));

    notify('success', `Exchange request marked as ${status}.`);
  };

  const clearAllData = () => {
    markAllCatalogueMigrationsCompleted();
    setState(createEmptyLibraryState());
    setSelectedBookId(null);
    notify('info', 'All catalogue data cleared.');
  };

  const restoreDemoData = () => {
    const verified = resetLibraryToInitialState();
    setState(verified);
    setSelectedBookId(verified.books[0]?.id ?? null);
    notify('success', "Restored St. Dominic's verified school shelf catalogue.");
  };

  return (
    <LibraryContext.Provider
      value={{
        state,
        activePage,
        selectedBookId,
        catalogueSearch,
        setCatalogueSearch,
        catalogueVerificationFilter,
        setCatalogueVerificationFilter,
        navigateTo,
        isDemoAdmin,
        setDemoAdmin,
        hasDemoRecords,
        toasts,
        dismissToast,
        notify,
        confirmRequest,
        requestConfirm,
        closeConfirm,
        recentUndoSnapshot,
        undoLastEdit,
        dismissUndo,
        getBookAvailability,
        isTransactionOverdue,
        addBook,
        updateBook,
        editBookDetails,
        bulkUpdateBooks,
        updateBookCategory,
        deleteBook,
        addPhysicalCopy,
        verifyBookCopiesAvailable,
        deletePhysicalCopy,
        importCatalogueRecords,
        addStudent,
        updateStudent,
        issueBook,
        returnBook,
        submitExchangeRequest,
        updateExchangeStatus,
        clearAllData,
        restoreDemoData,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
};

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within LibraryProvider');
  }
  return ctx;
}
