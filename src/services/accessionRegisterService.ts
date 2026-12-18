import {
  AccessionBookStatus,
  AccessionCondition,
  AccessionEditHistoryEntry,
  AccessionRecord,
  BookCategory,
  BookLanguage,
  BookTitle,
  CopyCondition,
  CopyStatus,
  LibraryState,
  PhysicalCopy,
} from '../types/library';
import { inferCategory, normalizeTitleKey } from '../utils/csvImporter';

export interface CreateAccessionPayload {
  /** Optional explicit historical accession number (positive integer). When omitted, auto-generates next sequential integer. */
  customAccessionNumber?: number;
  /** Optional existing BookTitle.id to link this physical copy to directly. */
  linkedBookId?: number;
  bookTitle: string;
  bookTitleKannada?: string;
  authorName: string;
  authorNameKannada?: string;
  ddc?: string;
  category?: BookCategory;
  publisher?: string;
  edition?: string;
  publicationYear?: string;
  isbn?: string;
  language?: BookLanguage;
  shelfLocation?: string;
  dateOfAccession?: string;
  condition?: AccessionCondition;
  status?: AccessionBookStatus;
  notes?: string;
}

export interface UpdateAccessionPayload {
  bookTitle: string;
  bookTitleKannada?: string;
  authorName: string;
  authorNameKannada?: string;
  ddc?: string;
  category?: BookCategory;
  publisher?: string;
  edition?: string;
  publicationYear?: string;
  isbn?: string;
  language?: BookLanguage;
  shelfLocation?: string;
  dateOfAccession: string;
  condition: AccessionCondition;
  status: AccessionBookStatus;
  notes?: string;
}

export interface AccessionMutationResult {
  ok: boolean;
  error?: string;
  record?: AccessionRecord;
  nextState: LibraryState;
}

export interface BulkAccessionImportResult {
  importedCount: number;
  linkedExistingTitlesCount: number;
  createdNewTitlesCount: number;
  nextState: LibraryState;
}

export function todayIsoDate(): string {
  return new Date().toISOString().split('T')[0];
}

export function mapAccessionStatusToCopyStatus(status: AccessionBookStatus): CopyStatus {
  if (status === 'Available') return 'Available';
  if (status === 'Issued') return 'Issued';
  return 'Missing / Repair';
}

export function mapAccessionConditionToCopyCondition(
  condition: AccessionCondition
): CopyCondition {
  if (condition === 'Damaged') return 'Worn';
  return 'Good';
}

export function parsePositiveAccessionInt(raw: string | number | undefined | null): number | null {
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  if (!str) return null;
  if (!/^\d+$/.test(str)) return null;
  const num = Number.parseInt(str, 10);
  if (!Number.isSafeInteger(num) || num < 1) return null;
  return num;
}

export function validateOptionalDdc(rawDdc: string | undefined): { valid: boolean; error?: string } {
  const trimmed = (rawDdc || '').trim();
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

/**
 * Returns the set of all currently occupied numeric accession numbers across
 * both accessionRecords and existing PhysicalCopy rows.
 */
export function getActiveNumericAccessionSet(state: LibraryState): Set<number> {
  const used = new Set<number>();
  for (const rec of state.accessionRecords || []) {
    if (typeof rec.accessionNumber === 'number' && rec.accessionNumber >= 1) {
      used.add(rec.accessionNumber);
    }
  }
  for (const copy of state.copies || []) {
    const parsed = parsePositiveAccessionInt(copy.accessionNumber);
    if (parsed !== null) {
      used.add(parsed);
    }
  }
  return used;
}

export function getRetiredAccessionSet(state: LibraryState): Set<number> {
  const retired = new Set<number>();
  for (const n of state.retiredAccessionNumbers || []) {
    if (typeof n === 'number' && n >= 1) {
      retired.add(n);
    }
  }
  return retired;
}

/**
 * Computes the next automatic sequential accession number (starting at 1).
 * Monotonic: never restarts on refresh, never duplicates active numbers,
 * and never reuses deleted/retired numbers.
 */
export function getNextAccessionNumber(state: LibraryState): number {
  let maxNum =
    typeof state.accessionSequenceLast === 'number' && state.accessionSequenceLast > 0
      ? state.accessionSequenceLast
      : 0;

  for (const rec of state.accessionRecords || []) {
    if (rec.accessionNumber > maxNum) {
      maxNum = rec.accessionNumber;
    }
  }
  for (const n of state.retiredAccessionNumbers || []) {
    if (n > maxNum) {
      maxNum = n;
    }
  }
  for (const copy of state.copies || []) {
    const parsed = parsePositiveAccessionInt(copy.accessionNumber);
    if (parsed !== null && parsed > maxNum) {
      maxNum = parsed;
    }
  }

  return maxNum + 1;
}

export function validateProposedAccessionNumber(
  state: LibraryState,
  accessionNumber: number,
  extraBatchNumbers?: Set<number>
): { valid: boolean; error?: string } {
  if (!Number.isSafeInteger(accessionNumber) || accessionNumber < 1) {
    return { valid: false, error: 'Accession number must be a whole number starting from 1.' };
  }
  const activeSet = getActiveNumericAccessionSet(state);
  if (activeSet.has(accessionNumber)) {
    return {
      valid: false,
      error: `Accession number ${accessionNumber} is already registered. Duplicate accession numbers are not allowed.`,
    };
  }
  const retiredSet = getRetiredAccessionSet(state);
  if (retiredSet.has(accessionNumber)) {
    return {
      valid: false,
      error: `Accession number ${accessionNumber} belonged to a deleted record and cannot be reused.`,
    };
  }
  if (extraBatchNumbers && extraBatchNumbers.has(accessionNumber)) {
    return {
      valid: false,
      error: `Duplicate accession number ${accessionNumber} found within the import file.`,
    };
  }
  return { valid: true };
}

function findMatchingCatalogueBook(
  books: BookTitle[],
  title: string,
  authorName: string,
  linkedBookId?: number
): BookTitle | undefined {
  if (linkedBookId !== undefined) {
    const direct = books.find((b) => b.id === linkedBookId);
    if (direct) return direct;
  }

  const normTitle = normalizeTitleKey(title);
  const matchingTitleBooks = books.filter((b) => normalizeTitleKey(b.title) === normTitle);
  if (matchingTitleBooks.length === 0) return undefined;
  if (matchingTitleBooks.length === 1) return matchingTitleBooks[0];

  const normAuthor = authorName.trim().toLowerCase();
  if (normAuthor && normAuthor !== 'unknown') {
    const authorMatch = matchingTitleBooks.find(
      (b) => b.author.trim().toLowerCase() === normAuthor
    );
    if (authorMatch) return authorMatch;
  }
  return matchingTitleBooks[0];
}

function detectLanguage(title: string, category?: BookCategory, explicit?: BookLanguage): BookLanguage {
  if (explicit) return explicit;
  if (/[\u0C80-\u0CFF]/.test(title) || category === 'Kannada Books') {
    return 'Kannada';
  }
  return 'English';
}

export function createAccessionRecordInState(
  state: LibraryState,
  payload: CreateAccessionPayload
): AccessionMutationResult {
  const cleanTitle = payload.bookTitle.trim();
  if (!cleanTitle) {
    return { ok: false, error: 'Book Name / Title is required.', nextState: state };
  }

  const cleanAuthor = payload.authorName.trim();
  if (!cleanAuthor) {
    return {
      ok: false,
      error: 'Author Name is required (enter "Unknown" if the author is not available).',
      nextState: state,
    };
  }

  const ddcCheck = validateOptionalDdc(payload.ddc);
  if (!ddcCheck.valid) {
    return { ok: false, error: ddcCheck.error, nextState: state };
  }

  const assignedNumber =
    payload.customAccessionNumber !== undefined
      ? payload.customAccessionNumber
      : getNextAccessionNumber(state);

  const accValidation = validateProposedAccessionNumber(state, assignedNumber);
  if (!accValidation.valid) {
    return { ok: false, error: accValidation.error, nextState: state };
  }

  const nowIso = new Date().toISOString();
  const dateOfAccession = (payload.dateOfAccession || '').trim() || todayIsoDate();
  const condition: AccessionCondition = payload.condition || 'Good';
  const status: AccessionBookStatus = payload.status || 'Available';
  const cleanTitleKannada = (payload.bookTitleKannada || '').trim() || undefined;
  const cleanAuthorKannada = (payload.authorNameKannada || '').trim() || undefined;
  const cleanDdc = (payload.ddc || '').trim();
  const cleanPublisher = (payload.publisher || '').trim() || undefined;
  const cleanEdition = (payload.edition || '').trim() || undefined;
  const cleanYear = (payload.publicationYear || '').trim() || undefined;
  const cleanIsbn = (payload.isbn || '').trim() || undefined;
  const cleanShelf = (payload.shelfLocation || '').trim() || undefined;
  const cleanNotes = (payload.notes || '').trim() || undefined;

  const existingBook = findMatchingCatalogueBook(
    state.books,
    cleanTitle,
    cleanAuthor,
    payload.linkedBookId
  );

  let nextBooks = state.books;
  let targetBookId: number;
  let resolvedCategory: BookCategory;
  let resolvedLanguage: BookLanguage;

  if (existingBook) {
    targetBookId = existingBook.id;
    resolvedCategory = payload.category || existingBook.category;
    resolvedLanguage = payload.language || existingBook.language;
    // Preserve all existing verified catalogue metadata; only mark copyCountVerified true
    // so this newly registered physical copy is issuable in Issue & Return.
    if (!existingBook.copyCountVerified) {
      nextBooks = state.books.map((b) =>
        b.id === existingBook.id
          ? {
              ...b,
              copyCountVerified: true,
              copyVerificationNote: undefined,
            }
          : b
      );
    }
  } else {
    targetBookId =
      state.books.length > 0 ? Math.max(...state.books.map((b) => b.id)) + 1 : 1;
    resolvedCategory = payload.category || inferCategory('', cleanDdc, cleanTitle);
    resolvedLanguage = detectLanguage(cleanTitle, resolvedCategory, payload.language);

    const newCatalogueBook: BookTitle = {
      id: targetBookId,
      title: cleanTitle,
      titleKannada: cleanTitleKannada,
      author: cleanAuthor,
      authorKannada: cleanAuthorKannada,
      ddc: cleanDdc,
      category: resolvedCategory,
      language: resolvedLanguage,
      publisher: cleanPublisher,
      edition: cleanEdition,
      publicationYear: cleanYear,
      isbn: cleanIsbn,
      localShelfLabel: cleanShelf,
      sourceSection: 'Library Accession Register',
      sourceEntriesCount: 1,
      copyCountVerified: true,
      verificationStatus:
        cleanAuthor.toLowerCase() === 'unknown' || !cleanDdc
          ? 'Needs physical book check'
          : 'Verified',
      authorVerificationStatus:
        cleanAuthor.toLowerCase() === 'unknown' ? 'Unidentified' : 'Verified',
      ddcVerificationStatus: cleanDdc ? 'Verified' : 'Needs verification',
      notes: cleanNotes,
      addedAt: dateOfAccession,
      isDemo: false,
    };

    nextBooks = [newCatalogueBook, ...state.books];
  }

  const copyId = `COPY-ACC-${assignedNumber}-${Date.now().toString(36)}`;
  const newCopy: PhysicalCopy = {
    id: copyId,
    bookId: targetBookId,
    accessionNumber: String(assignedNumber),
    condition: mapAccessionConditionToCopyCondition(condition),
    status: mapAccessionStatusToCopyStatus(status),
    sourceNote: `Registered in Library Accession List (Acc. No. ${assignedNumber})`,
    isDemo: false,
  };

  const newRecord: AccessionRecord = {
    id: `ACC-${assignedNumber}`,
    accessionNumber: assignedNumber,
    bookId: targetBookId,
    copyId,
    bookTitle: cleanTitle,
    bookTitleKannada: cleanTitleKannada || existingBook?.titleKannada,
    authorName: cleanAuthor,
    authorNameKannada: cleanAuthorKannada || existingBook?.authorKannada,
    ddc: cleanDdc || existingBook?.ddc || undefined,
    category: resolvedCategory,
    publisher: cleanPublisher || existingBook?.publisher,
    edition: cleanEdition || existingBook?.edition,
    publicationYear: cleanYear || existingBook?.publicationYear,
    isbn: cleanIsbn || existingBook?.isbn,
    language: resolvedLanguage,
    shelfLocation: cleanShelf || existingBook?.localShelfLabel,
    dateOfAccession,
    condition,
    status,
    notes: cleanNotes,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextSequenceLast = Math.max(state.accessionSequenceLast || 0, assignedNumber);

  const nextState: LibraryState = {
    ...state,
    books: nextBooks,
    copies: [...state.copies, newCopy],
    accessionRecords: [...(state.accessionRecords || []), newRecord],
    accessionSequenceLast: nextSequenceLast,
    activities: [
      {
        id: `ACT-ACC-ADD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowIso,
        type: 'ACCESSION_ADD' as const,
        description: `Registered Accession No. ${assignedNumber}: "${cleanTitle}" (${cleanAuthor})`,
      },
      ...state.activities,
    ].slice(0, 50),
  };

  return { ok: true, record: newRecord, nextState };
}

export function updateAccessionRecordInState(
  state: LibraryState,
  recordId: string,
  payload: UpdateAccessionPayload,
  modifiedBy: string
): AccessionMutationResult {
  const existing = (state.accessionRecords || []).find((r) => r.id === recordId);
  if (!existing) {
    return { ok: false, error: 'Accession record not found.', nextState: state };
  }

  const cleanTitle = payload.bookTitle.trim();
  if (!cleanTitle) {
    return { ok: false, error: 'Book Name / Title cannot be empty.', nextState: state };
  }

  const cleanAuthor = payload.authorName.trim();
  if (!cleanAuthor) {
    return {
      ok: false,
      error: 'Author Name cannot be empty (enter "Unknown" if unavailable).',
      nextState: state,
    };
  }

  const ddcCheck = validateOptionalDdc(payload.ddc);
  if (!ddcCheck.valid) {
    return { ok: false, error: ddcCheck.error, nextState: state };
  }

  // Enforce circulation integrity: if an active loan exists for this physical copy,
  // status must stay "Issued" until returned via Issue & Return.
  const hasActiveLoan = state.transactions.some(
    (t) => t.copyId === existing.copyId && t.status === 'Issued'
  );
  if (hasActiveLoan && payload.status !== 'Issued') {
    return {
      ok: false,
      error:
        'This physical copy has an active student loan. Please record its return in Issue & Return first.',
      nextState: state,
    };
  }

  const nowIso = new Date().toISOString();
  const cleanTitleKannada = (payload.bookTitleKannada || '').trim() || undefined;
  const cleanAuthorKannada = (payload.authorNameKannada || '').trim() || undefined;
  const cleanDdc = (payload.ddc || '').trim() || undefined;
  const cleanPublisher = (payload.publisher || '').trim() || undefined;
  const cleanEdition = (payload.edition || '').trim() || undefined;
  const cleanYear = (payload.publicationYear || '').trim() || undefined;
  const cleanIsbn = (payload.isbn || '').trim() || undefined;
  const cleanShelf = (payload.shelfLocation || '').trim() || undefined;
  const cleanNotes = (payload.notes || '').trim() || undefined;
  const cleanDate = (payload.dateOfAccession || '').trim() || existing.dateOfAccession;

  const updatedRecord: AccessionRecord = {
    ...existing,
    // Accession number is strictly immutable during normal editing
    accessionNumber: existing.accessionNumber,
    bookTitle: cleanTitle,
    bookTitleKannada: cleanTitleKannada,
    authorName: cleanAuthor,
    authorNameKannada: cleanAuthorKannada,
    ddc: cleanDdc,
    category: payload.category || existing.category,
    publisher: cleanPublisher,
    edition: cleanEdition,
    publicationYear: cleanYear,
    isbn: cleanIsbn,
    language: payload.language || existing.language,
    shelfLocation: cleanShelf,
    dateOfAccession: cleanDate,
    condition: payload.condition,
    status: payload.status,
    notes: cleanNotes,
    updatedAt: nowIso,
  };

  const historyEntries: AccessionEditHistoryEntry[] = [];
  const pushDiff = (fieldChanged: string, prevVal: string | undefined, nextVal: string | undefined) => {
    const a = (prevVal || '').trim();
    const b = (nextVal || '').trim();
    if (a !== b) {
      historyEntries.push({
        id: `ACC-EDIT-${existing.accessionNumber}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        recordId: existing.id,
        accessionNumber: existing.accessionNumber,
        bookTitle: cleanTitle,
        fieldChanged,
        previousValue: a || 'Not recorded',
        newValue: b || 'Not recorded',
        changedAt: nowIso,
        modifiedBy,
      });
    }
  };

  pushDiff('Book Name', existing.bookTitle, updatedRecord.bookTitle);
  pushDiff('Kannada Book Name', existing.bookTitleKannada, updatedRecord.bookTitleKannada);
  pushDiff('Author Name', existing.authorName, updatedRecord.authorName);
  pushDiff('Kannada Author Name', existing.authorNameKannada, updatedRecord.authorNameKannada);
  pushDiff('DDC Number', existing.ddc, updatedRecord.ddc);
  pushDiff('Book Category', existing.category, updatedRecord.category);
  pushDiff('Publisher', existing.publisher, updatedRecord.publisher);
  pushDiff('Edition', existing.edition, updatedRecord.edition);
  pushDiff('Year of Publication', existing.publicationYear, updatedRecord.publicationYear);
  pushDiff('ISBN', existing.isbn, updatedRecord.isbn);
  pushDiff('Language', existing.language, updatedRecord.language);
  pushDiff('Shelf Location', existing.shelfLocation, updatedRecord.shelfLocation);
  pushDiff('Date of Accession', existing.dateOfAccession, updatedRecord.dateOfAccession);
  pushDiff('Physical Condition', existing.condition, updatedRecord.condition);
  pushDiff('Book Status', existing.status, updatedRecord.status);
  pushDiff('Notes', existing.notes, updatedRecord.notes);

  const nextCopies = state.copies.map((c) =>
    c.id === existing.copyId
      ? {
          ...c,
          condition: mapAccessionConditionToCopyCondition(updatedRecord.condition),
          status: mapAccessionStatusToCopyStatus(updatedRecord.status),
        }
      : c
  );

  const nextState: LibraryState = {
    ...state,
    copies: nextCopies,
    accessionRecords: (state.accessionRecords || []).map((r) =>
      r.id === recordId ? updatedRecord : r
    ),
    accessionEditHistory: [
      ...historyEntries,
      ...(state.accessionEditHistory || []),
    ].slice(0, 1000),
    activities: [
      {
        id: `ACT-ACC-EDIT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowIso,
        type: 'ACCESSION_EDIT' as const,
        description: `Updated Accession No. ${existing.accessionNumber} ("${cleanTitle}")${
          historyEntries.length > 0
            ? ` — ${historyEntries.map((h) => h.fieldChanged).join(', ')}`
            : ''
        }`,
      },
      ...state.activities,
    ].slice(0, 50),
  };

  return { ok: true, record: updatedRecord, nextState };
}

export function deleteAccessionRecordInState(
  state: LibraryState,
  recordId: string
): AccessionMutationResult {
  const existing = (state.accessionRecords || []).find((r) => r.id === recordId);
  if (!existing) {
    return { ok: false, error: 'Accession record not found.', nextState: state };
  }

  const linkedCopy = state.copies.find((c) => c.id === existing.copyId);
  const hasActiveLoan = state.transactions.some(
    (t) => t.copyId === existing.copyId && t.status === 'Issued'
  );

  if (existing.status === 'Issued' || linkedCopy?.status === 'Issued' || hasActiveLoan) {
    return {
      ok: false,
      error: `Cannot delete Accession No. ${existing.accessionNumber} while this book is currently issued. Record the return in Issue & Return first.`,
      nextState: state,
    };
  }

  const nowIso = new Date().toISOString();
  const nextCopies = state.copies.filter((c) => c.id !== existing.copyId);
  const bookStillHasVerifiedCopies = nextCopies.some(
    (c) => c.bookId === existing.bookId && c.status !== 'Unverified'
  );

  const nextBooks = state.books.map((b) =>
    b.id === existing.bookId && !bookStillHasVerifiedCopies
      ? {
          ...b,
          copyCountVerified: false,
          copyVerificationNote: 'Copy count needs verification',
        }
      : b
  );

  const retiredSet = getRetiredAccessionSet(state);
  retiredSet.add(existing.accessionNumber);

  const nextSequenceLast = Math.max(
    state.accessionSequenceLast || 0,
    existing.accessionNumber
  );

  const nextState: LibraryState = {
    ...state,
    books: nextBooks,
    copies: nextCopies,
    accessionRecords: (state.accessionRecords || []).filter((r) => r.id !== recordId),
    accessionSequenceLast: nextSequenceLast,
    retiredAccessionNumbers: Array.from(retiredSet).sort((a, b) => a - b),
    activities: [
      {
        id: `ACT-ACC-DEL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowIso,
        type: 'ACCESSION_DELETE' as const,
        description: `Deleted Accession No. ${existing.accessionNumber} ("${existing.bookTitle}"); number permanently retired and will not be reused.`,
      },
      ...state.activities,
    ].slice(0, 50),
  };

  return { ok: true, record: existing, nextState };
}

export function bulkImportAccessionRecordsInState(
  state: LibraryState,
  rows: CreateAccessionPayload[],
  fileName: string
): BulkAccessionImportResult {
  let workingState = state;
  let importedCount = 0;
  let linkedExistingTitlesCount = 0;
  let createdNewTitlesCount = 0;

  for (const row of rows) {
    const booksCountBefore = workingState.books.length;
    const res = createAccessionRecordInState(workingState, row);
    if (res.ok) {
      workingState = res.nextState;
      importedCount++;
      if (workingState.books.length > booksCountBefore) {
        createdNewTitlesCount++;
      } else {
        linkedExistingTitlesCount++;
      }
    }
  }

  if (importedCount > 0) {
    const nowIso = new Date().toISOString();
    // Collapse individual import activities into a single clean summary activity
    const trimmedActivities = workingState.activities.slice(importedCount);
    workingState = {
      ...workingState,
      activities: [
        {
          id: `ACT-ACC-IMP-${Date.now()}`,
          timestamp: nowIso,
          type: 'ACCESSION_IMPORT' as const,
          description: `Imported ${importedCount} accession ${
            importedCount === 1 ? 'record' : 'records'
          } from "${fileName}" (${linkedExistingTitlesCount} linked to existing titles, ${createdNewTitlesCount} new titles).`,
        },
        ...trimmedActivities,
      ].slice(0, 50),
    };
  }

  return {
    importedCount,
    linkedExistingTitlesCount,
    createdNewTitlesCount,
    nextState: workingState,
  };
}
