import {
  collection,
  doc,
  documentId,
  DocumentSnapshot,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryConstraint,
  runTransaction,
  serverTimestamp,
  startAfter,
  Unsubscribe,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isPermissionDeniedError,
  OperationType,
} from '../firebase';
import {
  AccessionBookStatus,
  AccessionCondition,
  AccessionEditHistoryEntry,
  AccessionRecord,
  ActivityLogItem,
  BookCategory,
  BookEditHistoryEntry,
  BookLanguage,
  BookTitle,
  CloudCounters,
  CopyCondition,
  CopyStatus,
  EditConflictInfo,
  ExchangeRequest,
  IssueTransaction,
  PhysicalCopy,
  StudentMember,
} from '../types/library';
import { inferCategory } from '../utils/csvImporter';
import {
  buildSearchTokens,
  extractPrimaryQueryToken,
  matchesSearchTerms,
  normalizeUnicodeText,
} from '../utils/unicodeSearch';
import {
  CreateAccessionPayload,
  mapAccessionConditionToCopyCondition,
  mapAccessionStatusToCopyStatus,
  parsePositiveAccessionInt,
  todayIsoDate,
  UpdateAccessionPayload,
  validateOptionalDdc,
} from './accessionRegisterService';

export interface CloudActor {
  uid: string;
  displayName: string;
}

export interface PaginatedResult<T> {
  items: T[];
  lastCursor: DocumentSnapshot | null;
  hasNextPage: boolean;
  totalEstimated?: number;
}

export interface AccessionPageQuery {
  pageSize: number;
  sortBy: 'acc-asc' | 'acc-desc' | 'title-asc' | 'title-desc' | 'author-asc' | 'date-desc';
  statusFilter: string;
  categoryFilter: string;
  searchQuery: string;
  cursor?: DocumentSnapshot | null;
}

export interface CataloguePageQuery {
  pageSize: number;
  sortBy: 'id-asc' | 'id-desc' | 'title-asc' | 'author-asc' | 'ddc-asc';
  categoryFilter: string;
  languageFilter: string;
  verificationFilter: string;
  searchQuery: string;
  cursor?: DocumentSnapshot | null;
}

export interface CloudAccessionMutationResult {
  ok: boolean;
  error?: string;
  record?: AccessionRecord;
  conflict?: EditConflictInfo<AccessionRecord>;
}

export interface CloudBookMutationResult {
  ok: boolean;
  error?: string;
  book?: BookTitle;
  conflict?: EditConflictInfo<BookTitle>;
}

export interface BatchedImportResult {
  importedCount: number;
  skippedCount: number;
  errors: Array<{ rowNumber: number; accessionNumber?: number; bookTitle: string; reason: string }>;
}

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    const fn = (val as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') return fn().toISOString();
  }
  return new Date().toISOString();
}

function clampStr(val: string | undefined | null, maxLen: number): string | undefined {
  if (val === undefined || val === null) return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function docToAccessionRecord(snap: DocumentSnapshot): AccessionRecord {
  const d = snap.data() || {};
  return {
    id: String(d.id || `ACC-${snap.id}`),
    accessionNumber: Number(d.accessionNumber || snap.id),
    bookId: Number(d.bookId || 1),
    copyId: String(d.copyId || `COPY-ACC-${snap.id}`),
    bookTitle: String(d.bookTitle || ''),
    bookTitleKannada: d.bookTitleKannada ? String(d.bookTitleKannada) : undefined,
    authorName: String(d.authorName || 'Unknown'),
    authorNameKannada: d.authorNameKannada ? String(d.authorNameKannada) : undefined,
    ddc: d.ddc ? String(d.ddc) : undefined,
    category: d.category as BookCategory | undefined,
    publisher: d.publisher ? String(d.publisher) : undefined,
    edition: d.edition ? String(d.edition) : undefined,
    publicationYear: d.publicationYear ? String(d.publicationYear) : undefined,
    isbn: d.isbn ? String(d.isbn) : undefined,
    language: d.language as BookLanguage | undefined,
    shelfLocation: d.shelfLocation ? String(d.shelfLocation) : undefined,
    dateOfAccession: String(d.dateOfAccession || todayIsoDate()),
    condition: (d.condition as AccessionCondition) || 'Good',
    status: (d.status as AccessionBookStatus) || 'Available',
    notes: d.notes ? String(d.notes) : undefined,
    version: typeof d.version === 'number' ? d.version : 1,
    createdByUid: d.createdByUid ? String(d.createdByUid) : undefined,
    createdByName: d.createdByName ? String(d.createdByName) : undefined,
    updatedByUid: d.updatedByUid ? String(d.updatedByUid) : undefined,
    updatedByName: d.updatedByName ? String(d.updatedByName) : undefined,
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export function docToBookTitle(snap: DocumentSnapshot): BookTitle {
  const d = snap.data() || {};
  return {
    id: Number(d.id || snap.id),
    bookNumber: typeof d.bookNumber === 'number' ? d.bookNumber : undefined,
    title: String(d.title || ''),
    titleKannada: d.titleKannada ? String(d.titleKannada) : undefined,
    author: String(d.author || ''),
    authorKannada: d.authorKannada ? String(d.authorKannada) : undefined,
    coAuthors: d.coAuthors ? String(d.coAuthors) : undefined,
    editor: d.editor ? String(d.editor) : undefined,
    illustrator: d.illustrator ? String(d.illustrator) : undefined,
    translator: d.translator ? String(d.translator) : undefined,
    ddc: String(d.ddc || ''),
    category: (d.category as BookCategory) || 'Others',
    language: (d.language as BookLanguage) || 'English',
    publisher: d.publisher ? String(d.publisher) : undefined,
    series: d.series ? String(d.series) : undefined,
    isbn: d.isbn ? String(d.isbn) : undefined,
    edition: d.edition ? String(d.edition) : undefined,
    publicationYear: d.publicationYear ? String(d.publicationYear) : undefined,
    volumeNumber: d.volumeNumber ? String(d.volumeNumber) : undefined,
    volumeSubtitle: d.volumeSubtitle ? String(d.volumeSubtitle) : undefined,
    setName: d.setName ? String(d.setName) : undefined,
    localShelfLabel: d.localShelfLabel ? String(d.localShelfLabel) : undefined,
    sourceSection: d.sourceSection ? String(d.sourceSection) : undefined,
    sourceEntriesCount: typeof d.sourceEntriesCount === 'number' ? d.sourceEntriesCount : 1,
    copyCountVerified: Boolean(d.copyCountVerified),
    copyVerificationNote: d.copyVerificationNote ? String(d.copyVerificationNote) : undefined,
    verificationStatus: (d.verificationStatus as BookTitle['verificationStatus']) || 'Verified',
    authorVerificationStatus: d.authorVerificationStatus as BookTitle['authorVerificationStatus'],
    ddcVerificationStatus: d.ddcVerificationStatus as BookTitle['ddcVerificationStatus'],
    needsDuplicateReview: typeof d.needsDuplicateReview === 'boolean' ? d.needsDuplicateReview : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    researchNotes: d.researchNotes ? String(d.researchNotes) : undefined,
    addedAt: String(d.addedAt || todayIsoDate()),
    version: typeof d.version === 'number' ? d.version : 1,
    createdByUid: d.createdByUid ? String(d.createdByUid) : undefined,
    createdByName: d.createdByName ? String(d.createdByName) : undefined,
    updatedByUid: d.updatedByUid ? String(d.updatedByUid) : undefined,
    updatedByName: d.updatedByName ? String(d.updatedByName) : undefined,
    updatedAt: tsToIso(d.updatedAt),
    isDemo: false,
  };
}

export function buildFirestoreBookDoc(
  book: BookTitle,
  actor: CloudActor,
  version: number,
  isCreate: boolean,
  existingMeta?: { createdByUid?: string; createdByName?: string; createdAt?: unknown }
): Record<string, unknown> {
  const title = (book.title || 'Untitled').trim().slice(0, 300);
  const titleKannada = clampStr(book.titleKannada, 300);
  const author = (book.author || '').trim().slice(0, 240);
  const authorKannada = clampStr(book.authorKannada, 240);
  const ddc = (book.ddc || '').trim().slice(0, 40);

  const tokens = buildSearchTokens({
    bookId: book.id,
    bookNumber: book.bookNumber,
    title,
    titleKannada,
    author,
    authorKannada,
    ddc,
    publisher: book.publisher,
    isbn: book.isbn,
    shelfLocation: book.localShelfLabel,
  });

  return stripUndefined({
    id: book.id,
    bookNumber: typeof book.bookNumber === 'number' ? book.bookNumber : undefined,
    title,
    titleLower: normalizeUnicodeText(title).slice(0, 300),
    titleKannada,
    author,
    authorLower: normalizeUnicodeText(author).slice(0, 240),
    authorKannada,
    coAuthors: clampStr(book.coAuthors, 240),
    editor: clampStr(book.editor, 200),
    illustrator: clampStr(book.illustrator, 200),
    translator: clampStr(book.translator, 200),
    ddc,
    category: (book.category || 'Others').slice(0, 80),
    language:
      book.language === 'Kannada' || book.language === 'Multilingual'
        ? book.language
        : 'English',
    publisher: clampStr(book.publisher, 200),
    series: clampStr(book.series, 200),
    isbn: clampStr(book.isbn, 40),
    edition: clampStr(book.edition, 80),
    publicationYear: clampStr(book.publicationYear, 32),
    volumeNumber: clampStr(book.volumeNumber, 40),
    volumeSubtitle: clampStr(book.volumeSubtitle, 200),
    setName: clampStr(book.setName, 200),
    localShelfLabel: clampStr(book.localShelfLabel, 120),
    sourceSection: clampStr(book.sourceSection, 120),
    sourceEntriesCount: typeof book.sourceEntriesCount === 'number' ? book.sourceEntriesCount : 1,
    copyCountVerified: Boolean(book.copyCountVerified),
    copyVerificationNote: clampStr(book.copyVerificationNote, 240),
    verificationStatus: (book.verificationStatus || 'Verified').slice(0, 80),
    authorVerificationStatus: clampStr(book.authorVerificationStatus, 60),
    ddcVerificationStatus: clampStr(book.ddcVerificationStatus, 60),
    needsDuplicateReview:
      typeof book.needsDuplicateReview === 'boolean' ? book.needsDuplicateReview : undefined,
    notes: clampStr(book.notes, 1000),
    researchNotes: clampStr(book.researchNotes, 1000),
    addedAt: clampStr(book.addedAt, 40) || todayIsoDate(),
    searchTokens: tokens,
    visibility: 'library',
    version,
    createdByUid: isCreate ? actor.uid : existingMeta?.createdByUid || actor.uid,
    createdByName: isCreate
      ? actor.displayName.slice(0, 120)
      : (existingMeta?.createdByName || actor.displayName).slice(0, 120),
    updatedByUid: actor.uid,
    updatedByName: actor.displayName.slice(0, 120),
    createdAt: isCreate ? serverTimestamp() : existingMeta?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export function buildFirestoreAccessionDoc(
  rec: {
    accessionNumber: number;
    bookId: number;
    copyId: string;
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
  },
  actor: CloudActor,
  version: number,
  isCreate: boolean,
  existingMeta?: { createdByUid?: string; createdByName?: string; createdAt?: unknown }
): Record<string, unknown> {
  const bookTitle = rec.bookTitle.trim().slice(0, 300);
  const bookTitleKannada = clampStr(rec.bookTitleKannada, 300);
  const authorName = rec.authorName.trim().slice(0, 240);
  const authorNameKannada = clampStr(rec.authorNameKannada, 240);
  const ddc = clampStr(rec.ddc, 40);
  const publisher = clampStr(rec.publisher, 200);
  const shelfLocation = clampStr(rec.shelfLocation, 120);
  const isbn = clampStr(rec.isbn, 40);

  const tokens = buildSearchTokens({
    accessionNumber: rec.accessionNumber,
    title: bookTitle,
    titleKannada: bookTitleKannada,
    author: authorName,
    authorKannada: authorNameKannada,
    ddc,
    publisher,
    isbn,
    shelfLocation,
  });

  return stripUndefined({
    id: `ACC-${rec.accessionNumber}`,
    accessionNumber: rec.accessionNumber,
    bookId: rec.bookId,
    copyId: rec.copyId,
    bookTitle,
    bookTitleLower: normalizeUnicodeText(bookTitle).slice(0, 300),
    bookTitleKannada,
    authorName,
    authorNameLower: normalizeUnicodeText(authorName).slice(0, 240),
    authorNameKannada,
    ddc,
    category: rec.category,
    publisher,
    edition: clampStr(rec.edition, 80),
    publicationYear: clampStr(rec.publicationYear, 32),
    isbn,
    language: rec.language,
    shelfLocation,
    dateOfAccession: (rec.dateOfAccession || todayIsoDate()).slice(0, 32),
    condition: rec.condition,
    status: rec.status,
    notes: clampStr(rec.notes, 1000),
    searchTokens: tokens,
    visibility: 'library',
    version,
    createdByUid: isCreate ? actor.uid : existingMeta?.createdByUid || actor.uid,
    createdByName: isCreate
      ? actor.displayName.slice(0, 120)
      : (existingMeta?.createdByName || actor.displayName).slice(0, 120),
    updatedByUid: actor.uid,
    updatedByName: actor.displayName.slice(0, 120),
    createdAt: isCreate ? serverTimestamp() : existingMeta?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

// -----------------------------------------------------------------------------
// Live Counters & Server-Side Aggregate Counts
// -----------------------------------------------------------------------------

export function subscribeToLibraryCounters(
  onUpdate: (counters: CloudCounters | null) => void
): Unsubscribe {
  const ref = doc(db, 'libraryMeta', 'counters');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const d = snap.data();
      onUpdate({
        accessionSequenceLast: Number(d.accessionSequenceLast || 0),
        nextBookId: Number(d.nextBookId || 1),
        totalBooks: Number(d.totalBooks || 0),
        totalAccessions: Number(d.totalAccessions || 0),
        totalAvailableAccessions: Number(d.totalAvailableAccessions || 0),
        totalIssuedAccessions: Number(d.totalIssuedAccessions || 0),
        retiredCount: Number(d.retiredCount || 0),
        migrationCompletedAt: d.migrationCompletedAt ? String(d.migrationCompletedAt) : undefined,
        migrationVersion: d.migrationVersion ? String(d.migrationVersion) : undefined,
        updatedByUid: d.updatedByUid ? String(d.updatedByUid) : undefined,
        updatedByName: d.updatedByName ? String(d.updatedByName) : undefined,
        updatedAt: tsToIso(d.updatedAt),
      });
    },
    (error) => {
      if (!isPermissionDeniedError(error)) {
        console.warn('Counters listener warning:', error.message);
      }
      onUpdate(null);
    }
  );
}

export async function fetchServerAccessionCounts(): Promise<{
  total: number;
  available: number;
  issued: number;
}> {
  try {
    const col = collection(db, 'accessionRecords');
    const [allSnap, availSnap, issuedSnap] = await Promise.all([
      getCountFromServer(query(col, where('visibility', '==', 'library'))),
      getCountFromServer(
        query(col, where('visibility', '==', 'library'), where('status', '==', 'Available'))
      ),
      getCountFromServer(
        query(col, where('visibility', '==', 'library'), where('status', '==', 'Issued'))
      ),
    ]);
    return {
      total: allSnap.data().count,
      available: availSnap.data().count,
      issued: issuedSnap.data().count,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'accessionRecords');
  }
}

export async function fetchServerBooksCount(): Promise<number> {
  try {
    const snap = await getCountFromServer(
      query(collection(db, 'books'), where('visibility', '==', 'library'))
    );
    return snap.data().count;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'books');
  }
}

// -----------------------------------------------------------------------------
// Server-Side Paginated & Indexed Queries (5,000+ Records)
// -----------------------------------------------------------------------------

export async function fetchAccessionPage(
  params: AccessionPageQuery
): Promise<PaginatedResult<AccessionRecord>> {
  const { pageSize, sortBy, statusFilter, categoryFilter, searchQuery, cursor } = params;
  const trimmedSearch = searchQuery.trim();
  const col = collection(db, 'accessionRecords');

  try {
    // Fast-path: Exact numeric accession number lookup (1 Firestore read even with 50,000 rows!)
    const exactNum = parsePositiveAccessionInt(trimmedSearch);
    if (exactNum !== null && String(exactNum) === trimmedSearch) {
      const directSnap = await getDoc(doc(db, 'accessionRecords', String(exactNum)));
      if (directSnap.exists()) {
        const rec = docToAccessionRecord(directSnap);
        const matchesFilters =
          (statusFilter === 'All' || rec.status === statusFilter) &&
          (categoryFilter === 'All' || rec.category === categoryFilter);
        return {
          items: matchesFilters ? [rec] : [],
          lastCursor: null,
          hasNextPage: false,
        };
      }
      // Also fall through to token search in case the number appears inside a title/DDC/year
    }

    const primaryToken = extractPrimaryQueryToken(trimmedSearch);
    const hasSearch = primaryToken.length > 0;

    // Build primary indexed Firestore query
    const buildQuery = (includeFiltersInFirestore: boolean) => {
      const constraints: QueryConstraint[] = [where('visibility', '==', 'library')];
      if (hasSearch) {
        constraints.push(where('searchTokens', 'array-contains', primaryToken));
      }
      if (includeFiltersInFirestore && statusFilter !== 'All') {
        constraints.push(where('status', '==', statusFilter));
      }
      if (includeFiltersInFirestore && categoryFilter !== 'All') {
        constraints.push(where('category', '==', categoryFilter));
      }

      if (!hasSearch) {
        switch (sortBy) {
          case 'acc-desc':
            constraints.push(orderBy('accessionNumber', 'desc'), orderBy(documentId(), 'desc'));
            break;
          case 'title-asc':
            constraints.push(orderBy('bookTitleLower', 'asc'), orderBy(documentId(), 'asc'));
            break;
          case 'title-desc':
            constraints.push(orderBy('bookTitleLower', 'desc'), orderBy(documentId(), 'desc'));
            break;
          case 'author-asc':
            constraints.push(orderBy('authorNameLower', 'asc'), orderBy(documentId(), 'asc'));
            break;
          case 'date-desc':
            constraints.push(orderBy('dateOfAccession', 'desc'), orderBy(documentId(), 'desc'));
            break;
          case 'acc-asc':
          default:
            constraints.push(orderBy('accessionNumber', 'asc'), orderBy(documentId(), 'asc'));
            break;
        }
      }

      if (cursor) {
        constraints.push(startAfter(cursor));
      }
      constraints.push(limit(hasSearch ? Math.min(pageSize * 2, 200) : pageSize + 1));
      return query(col, ...constraints);
    };

    let snap;
    try {
      snap = await getDocs(buildQuery(true));
    } catch (indexErr) {
      // Fallback if a multi-field composite index is still building: query with single index & refine page
      const msg = indexErr instanceof Error ? indexErr.message : '';
      if (msg.includes('index') || msg.includes('failed-precondition')) {
        const fallbackConstraints: QueryConstraint[] = [where('visibility', '==', 'library')];
        if (hasSearch) {
          fallbackConstraints.push(where('searchTokens', 'array-contains', primaryToken));
        } else {
          fallbackConstraints.push(
            orderBy('accessionNumber', sortBy === 'acc-desc' ? 'desc' : 'asc'),
            orderBy(documentId(), sortBy === 'acc-desc' ? 'desc' : 'asc')
          );
        }
        if (cursor) fallbackConstraints.push(startAfter(cursor));
        fallbackConstraints.push(limit(pageSize + 1));
        snap = await getDocs(query(col, ...fallbackConstraints));
      } else {
        throw indexErr;
      }
    }

    const rawDocs = snap.docs;
    const hasNextPage = !hasSearch && rawDocs.length > pageSize;
    const pageDocs = hasNextPage ? rawDocs.slice(0, pageSize) : rawDocs;

    let items = pageDocs.map(docToAccessionRecord);

    // Refine multi-term Unicode queries and any fallback filters
    if (statusFilter !== 'All') {
      items = items.filter((r) => r.status === statusFilter);
    }
    if (categoryFilter !== 'All') {
      items = items.filter((r) => r.category === categoryFilter);
    }
    if (trimmedSearch) {
      items = items.filter((r) =>
        matchesSearchTerms(
          [
            r.accessionNumber,
            r.bookTitle,
            r.bookTitleKannada,
            r.authorName,
            r.authorNameKannada,
            r.ddc,
            r.publisher,
            r.isbn,
            r.shelfLocation,
          ],
          trimmedSearch
        )
      );
      items.sort((a, b) =>
        sortBy === 'acc-desc'
          ? b.accessionNumber - a.accessionNumber
          : a.accessionNumber - b.accessionNumber
      );
      items = items.slice(0, pageSize);
    }

    return {
      items,
      lastCursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasNextPage,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'accessionRecords');
  }
}

export async function fetchCatalogueBooksPage(
  params: CataloguePageQuery
): Promise<PaginatedResult<BookTitle>> {
  const {
    pageSize,
    sortBy,
    categoryFilter,
    languageFilter,
    verificationFilter,
    searchQuery,
    cursor,
  } = params;
  const trimmedSearch = searchQuery.trim();
  const col = collection(db, 'books');

  try {
    const primaryToken = extractPrimaryQueryToken(trimmedSearch);
    const hasSearch = primaryToken.length > 0;

    const constraints: QueryConstraint[] = [where('visibility', '==', 'library')];
    if (hasSearch) {
      constraints.push(where('searchTokens', 'array-contains', primaryToken));
    } else {
      if (categoryFilter !== 'All') constraints.push(where('category', '==', categoryFilter));
      if (languageFilter !== 'All') constraints.push(where('language', '==', languageFilter));
      if (verificationFilter !== 'All') {
        constraints.push(where('verificationStatus', '==', verificationFilter));
      }
      switch (sortBy) {
        case 'id-desc':
          constraints.push(orderBy('id', 'desc'), orderBy(documentId(), 'desc'));
          break;
        case 'title-asc':
          constraints.push(orderBy('titleLower', 'asc'), orderBy(documentId(), 'asc'));
          break;
        case 'author-asc':
          constraints.push(orderBy('authorLower', 'asc'), orderBy(documentId(), 'asc'));
          break;
        case 'ddc-asc':
          constraints.push(orderBy('ddc', 'asc'), orderBy(documentId(), 'asc'));
          break;
        case 'id-asc':
        default:
          constraints.push(orderBy('id', 'asc'), orderBy(documentId(), 'asc'));
          break;
      }
    }
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(hasSearch ? Math.min(pageSize * 2, 200) : pageSize + 1));

    let snap;
    try {
      snap = await getDocs(query(col, ...constraints));
    } catch (indexErr) {
      const msg = indexErr instanceof Error ? indexErr.message : '';
      if (msg.includes('index') || msg.includes('failed-precondition')) {
        const fallback: QueryConstraint[] = [where('visibility', '==', 'library')];
        if (hasSearch) {
          fallback.push(where('searchTokens', 'array-contains', primaryToken));
        } else {
          fallback.push(orderBy('id', 'asc'), orderBy(documentId(), 'asc'));
        }
        if (cursor) fallback.push(startAfter(cursor));
        fallback.push(limit(pageSize + 1));
        snap = await getDocs(query(col, ...fallback));
      } else {
        throw indexErr;
      }
    }

    const rawDocs = snap.docs;
    const hasNextPage = !hasSearch && rawDocs.length > pageSize;
    const pageDocs = hasNextPage ? rawDocs.slice(0, pageSize) : rawDocs;

    let items = pageDocs.map(docToBookTitle);
    if (categoryFilter !== 'All') items = items.filter((b) => b.category === categoryFilter);
    if (languageFilter !== 'All') items = items.filter((b) => b.language === languageFilter);
    if (verificationFilter !== 'All') {
      items = items.filter((b) => b.verificationStatus === verificationFilter);
    }
    if (trimmedSearch) {
      items = items.filter((b) =>
        matchesSearchTerms(
          [
            b.id,
            b.bookNumber,
            b.title,
            b.titleKannada,
            b.author,
            b.authorKannada,
            b.ddc,
            b.publisher,
            b.isbn,
            b.localShelfLabel,
          ],
          trimmedSearch
        )
      );
      items = items.slice(0, pageSize);
    }

    return {
      items,
      lastCursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasNextPage,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'books');
  }
}

export async function fetchAccessionRecordHistoryCloud(
  recordId: string
): Promise<AccessionEditHistoryEntry[]> {
  try {
    const q = query(
      collection(db, 'editHistory'),
      where('visibility', '==', 'staff'),
      where('scope', '==', 'accession'),
      where('recordId', '==', recordId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          recordId: String(data.recordId || recordId),
          accessionNumber: Number(data.accessionNumber || 0),
          bookTitle: String(data.bookTitle || ''),
          fieldChanged: String(data.fieldChanged || ''),
          previousValue: String(data.previousValue || 'Not recorded'),
          newValue: String(data.newValue || 'Not recorded'),
          changedAt: tsToIso(data.createdAt),
          modifiedBy: String(data.modifiedByName || 'Librarian'),
        };
      })
      .sort((a, b) => b.changedAt.localeCompare(a.changedAt));
  } catch {
    return [];
  }
}

export async function fetchAllAccessionRecordsForExportCloud(): Promise<AccessionRecord[]> {
  const all: AccessionRecord[] = [];
  let cursor: DocumentSnapshot | null = null;
  const col = collection(db, 'accessionRecords');
  try {
    while (true) {
      const constraints: QueryConstraint[] = [
        where('visibility', '==', 'library'),
        orderBy('accessionNumber', 'asc'),
        orderBy(documentId(), 'asc'),
        limit(500),
      ];
      if (cursor) constraints.push(startAfter(cursor));
      const snap = await getDocs(query(col, ...constraints));
      if (snap.empty) break;
      all.push(...snap.docs.map(docToAccessionRecord));
      if (snap.docs.length < 500) break;
      cursor = snap.docs[snap.docs.length - 1];
    }
    return all;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'accessionRecords');
  }
}

// -----------------------------------------------------------------------------
// Atomic Multi-User Transactions (Duplicate-Proof & Conflict-Aware)
// -----------------------------------------------------------------------------

export async function createAccessionRecordCloud(
  payload: CreateAccessionPayload & {
    bookTitleKannada?: string;
    authorNameKannada?: string;
  },
  actor: CloudActor
): Promise<CloudAccessionMutationResult> {
  const cleanTitle = payload.bookTitle.trim();
  if (!cleanTitle) return { ok: false, error: 'Book Name / Title is required.' };
  const cleanAuthor = payload.authorName.trim();
  if (!cleanAuthor) {
    return {
      ok: false,
      error: 'Author Name is required (enter "Unknown" if unavailable).',
    };
  }
  const ddcCheck = validateOptionalDdc(payload.ddc);
  if (!ddcCheck.valid) return { ok: false, error: ddcCheck.error };

  const countersRef = doc(db, 'libraryMeta', 'counters');

  try {
    const created = await runTransaction(db, async (tx) => {
      const countersSnap = await tx.get(countersRef);
      const countersData = countersSnap.exists() ? countersSnap.data() : null;
      const currentSeq = Number(countersData?.accessionSequenceLast || 0);
      const currentNextBookId = Number(countersData?.nextBookId || 351);

      const assignedNumber =
        payload.customAccessionNumber !== undefined
          ? payload.customAccessionNumber
          : currentSeq + 1;

      if (!Number.isSafeInteger(assignedNumber) || assignedNumber < 1) {
        throw new Error('VALIDATION:Accession number must be a positive whole number starting from 1.');
      }

      const accRef = doc(db, 'accessionRecords', String(assignedNumber));
      const retiredRef = doc(db, 'accessionRetired', String(assignedNumber));
      const [accSnap, retiredSnap] = await Promise.all([tx.get(accRef), tx.get(retiredRef)]);

      if (accSnap.exists()) {
        throw new Error(
          `DUPLICATE:Accession number ${assignedNumber} is already registered by another librarian. Duplicate accession numbers are blocked.`
        );
      }
      if (retiredSnap.exists()) {
        throw new Error(
          `RETIRED:Accession number ${assignedNumber} belonged to a deleted record and cannot be reused.`
        );
      }

      let targetBookId = payload.linkedBookId;
      let existingBookSnap: DocumentSnapshot | null = null;
      if (targetBookId !== undefined) {
        const bRef = doc(db, 'books', String(targetBookId));
        const bSnap = await tx.get(bRef);
        if (bSnap.exists()) {
          existingBookSnap = bSnap;
        } else {
          targetBookId = undefined;
        }
      }

      const cleanDdc = (payload.ddc || '').trim();
      const dateOfAccession = (payload.dateOfAccession || '').trim() || todayIsoDate();
      const condition: AccessionCondition = payload.condition || 'Good';
      const status: AccessionBookStatus = payload.status || 'Available';
      const resolvedCategory: BookCategory =
        payload.category ||
        (existingBookSnap?.data()?.category as BookCategory) ||
        inferCategory('', cleanDdc, cleanTitle);
      const resolvedLanguage: BookLanguage =
        payload.language ||
        (existingBookSnap?.data()?.language as BookLanguage) ||
        (/[\u0C80-\u0CFF]/.test(cleanTitle) ||
        Boolean(payload.bookTitleKannada?.trim()) ||
        resolvedCategory === 'Kannada Books'
          ? 'Kannada'
          : 'English');

      let createdNewBook = false;
      let nextBookIdAfter = currentNextBookId;

      if (!existingBookSnap) {
        targetBookId = currentNextBookId;
        nextBookIdAfter = currentNextBookId + 1;
        createdNewBook = true;
        const newBook: BookTitle = {
          id: targetBookId,
          title: cleanTitle,
          titleKannada: payload.bookTitleKannada?.trim() || undefined,
          author: cleanAuthor,
          authorKannada: payload.authorNameKannada?.trim() || undefined,
          ddc: cleanDdc,
          category: resolvedCategory,
          language: resolvedLanguage,
          publisher: payload.publisher?.trim() || undefined,
          edition: payload.edition?.trim() || undefined,
          publicationYear: payload.publicationYear?.trim() || undefined,
          isbn: payload.isbn?.trim() || undefined,
          localShelfLabel: payload.shelfLocation?.trim() || undefined,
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
          notes: payload.notes?.trim() || undefined,
          addedAt: dateOfAccession,
        };
        tx.set(doc(db, 'books', String(targetBookId)), buildFirestoreBookDoc(newBook, actor, 1, true));
      } else if (!existingBookSnap.data()?.copyCountVerified) {
        const existingBook = docToBookTitle(existingBookSnap);
        const existingRaw = existingBookSnap.data() || {};
        tx.set(
          doc(db, 'books', String(existingBook.id)),
          buildFirestoreBookDoc(
            { ...existingBook, copyCountVerified: true, copyVerificationNote: undefined },
            actor,
            (existingBook.version || 1) + 1,
            false,
            {
              createdByUid: existingRaw.createdByUid,
              createdByName: existingRaw.createdByName,
              createdAt: existingRaw.createdAt,
            }
          )
        );
      }

      const copyId = `COPY-ACC-${assignedNumber}`;
      tx.set(
        doc(db, 'copies', copyId),
        stripUndefined({
          id: copyId,
          bookId: targetBookId!,
          accessionNumber: String(assignedNumber),
          condition: mapAccessionConditionToCopyCondition(condition),
          status: mapAccessionStatusToCopyStatus(status),
          sourceNote: `Registered in Library Accession List (Acc. No. ${assignedNumber})`,
          visibility: 'library',
          version: 1,
          updatedByUid: actor.uid,
          updatedByName: actor.displayName.slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      const accData = buildFirestoreAccessionDoc(
        {
          accessionNumber: assignedNumber,
          bookId: targetBookId!,
          copyId,
          bookTitle: cleanTitle,
          bookTitleKannada: payload.bookTitleKannada,
          authorName: cleanAuthor,
          authorNameKannada: payload.authorNameKannada,
          ddc: cleanDdc || undefined,
          category: resolvedCategory,
          publisher: payload.publisher,
          edition: payload.edition,
          publicationYear: payload.publicationYear,
          isbn: payload.isbn,
          language: resolvedLanguage,
          shelfLocation: payload.shelfLocation,
          dateOfAccession,
          condition,
          status,
          notes: payload.notes,
        },
        actor,
        1,
        true
      );
      tx.set(accRef, accData);

      const nextSeq = Math.max(currentSeq, assignedNumber);
      const totalBooks = Number(countersData?.totalBooks || 0) + (createdNewBook ? 1 : 0);
      const totalAccessions = Number(countersData?.totalAccessions || 0) + 1;
      const totalAvailableAccessions =
        Number(countersData?.totalAvailableAccessions || 0) + (status === 'Available' ? 1 : 0);
      const totalIssuedAccessions =
        Number(countersData?.totalIssuedAccessions || 0) + (status === 'Issued' ? 1 : 0);

      tx.set(
        countersRef,
        stripUndefined({
          visibility: 'library',
          accessionSequenceLast: nextSeq,
          nextBookId: nextBookIdAfter,
          totalBooks,
          totalAccessions,
          totalAvailableAccessions,
          totalIssuedAccessions,
          retiredCount: Number(countersData?.retiredCount || 0),
          migrationCompletedAt: countersData?.migrationCompletedAt,
          migrationVersion: countersData?.migrationVersion,
          updatedByUid: actor.uid,
          updatedByName: actor.displayName.slice(0, 120),
          updatedAt: serverTimestamp(),
        })
      );

      const actId = `ACT-ACC-ADD-${assignedNumber}-${Date.now()}`;
      tx.set(doc(db, 'activities', actId), {
        id: actId,
        type: 'ACCESSION_ADD',
        description: `Registered Accession No. ${assignedNumber}: "${cleanTitle}" (${cleanAuthor})`.slice(0, 500),
        actorUid: actor.uid,
        actorName: actor.displayName.slice(0, 120),
        visibility: 'staff',
        createdAt: serverTimestamp(),
      });

      const nowIso = new Date().toISOString();
      const record: AccessionRecord = {
        id: `ACC-${assignedNumber}`,
        accessionNumber: assignedNumber,
        bookId: targetBookId!,
        copyId,
        bookTitle: cleanTitle,
        bookTitleKannada: payload.bookTitleKannada?.trim() || undefined,
        authorName: cleanAuthor,
        authorNameKannada: payload.authorNameKannada?.trim() || undefined,
        ddc: cleanDdc || undefined,
        category: resolvedCategory,
        publisher: payload.publisher?.trim() || undefined,
        edition: payload.edition?.trim() || undefined,
        publicationYear: payload.publicationYear?.trim() || undefined,
        isbn: payload.isbn?.trim() || undefined,
        language: resolvedLanguage,
        shelfLocation: payload.shelfLocation?.trim() || undefined,
        dateOfAccession,
        condition,
        status,
        notes: payload.notes?.trim() || undefined,
        version: 1,
        createdByUid: actor.uid,
        createdByName: actor.displayName,
        updatedByUid: actor.uid,
        updatedByName: actor.displayName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return record;
    });

    return { ok: true, record: created };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.startsWith('VALIDATION:') || msg.startsWith('DUPLICATE:') || msg.startsWith('RETIRED:')) {
      return { ok: false, error: msg.slice(msg.indexOf(':') + 1) };
    }
    if (isPermissionDeniedError(error)) {
      handleFirestoreError(error, OperationType.CREATE, 'accessionRecords');
    }
    return { ok: false, error: msg };
  }
}

export async function updateAccessionRecordCloud(
  accessionNumber: number,
  payload: UpdateAccessionPayload & {
    bookTitleKannada?: string;
    authorNameKannada?: string;
  },
  expectedVersion: number,
  actor: CloudActor,
  forceOverwrite = false
): Promise<CloudAccessionMutationResult> {
  const cleanTitle = payload.bookTitle.trim();
  if (!cleanTitle) return { ok: false, error: 'Book Name / Title cannot be empty.' };
  const cleanAuthor = payload.authorName.trim();
  if (!cleanAuthor) return { ok: false, error: 'Author Name cannot be empty.' };
  const ddcCheck = validateOptionalDdc(payload.ddc);
  if (!ddcCheck.valid) return { ok: false, error: ddcCheck.error };

  const accRef = doc(db, 'accessionRecords', String(accessionNumber));
  const countersRef = doc(db, 'libraryMeta', 'counters');

  try {
    const result = await runTransaction(db, async (tx) => {
      const [accSnap, countersSnap] = await Promise.all([tx.get(accRef), tx.get(countersRef)]);
      if (!accSnap.exists()) {
        throw new Error('NOT_FOUND:This accession record was deleted by another user.');
      }

      const raw = accSnap.data();
      const currentRecord = docToAccessionRecord(accSnap);
      const serverVersion = Number(raw.version || 1);

      // Optimistic Concurrency Conflict Detection
      if (!forceOverwrite && serverVersion !== expectedVersion) {
        return {
          conflict: {
            recordLabel: `Accession No. ${accessionNumber}`,
            clientVersion: expectedVersion,
            serverVersion,
            updatedByName: currentRecord.updatedByName || 'Another librarian',
            updatedAt: currentRecord.updatedAt,
            serverRecord: currentRecord,
          } as EditConflictInfo<AccessionRecord>,
        };
      }

      const nextVersion = serverVersion + 1;
      const updatedDoc = buildFirestoreAccessionDoc(
        {
          accessionNumber,
          bookId: currentRecord.bookId,
          copyId: currentRecord.copyId,
          bookTitle: cleanTitle,
          bookTitleKannada: payload.bookTitleKannada,
          authorName: cleanAuthor,
          authorNameKannada: payload.authorNameKannada,
          ddc: payload.ddc,
          category: payload.category || currentRecord.category,
          publisher: payload.publisher,
          edition: payload.edition,
          publicationYear: payload.publicationYear,
          isbn: payload.isbn,
          language: payload.language || currentRecord.language,
          shelfLocation: payload.shelfLocation,
          dateOfAccession: payload.dateOfAccession || currentRecord.dateOfAccession,
          condition: payload.condition,
          status: payload.status,
          notes: payload.notes,
        },
        actor,
        nextVersion,
        false,
        {
          createdByUid: raw.createdByUid,
          createdByName: raw.createdByName,
          createdAt: raw.createdAt,
        }
      );

      tx.set(accRef, updatedDoc);

      // Sync linked PhysicalCopy
      const copyRef = doc(db, 'copies', currentRecord.copyId);
      const copySnap = await tx.get(copyRef);
      if (copySnap.exists()) {
        const copyRaw = copySnap.data();
        tx.set(
          copyRef,
          stripUndefined({
            ...copyRaw,
            condition: mapAccessionConditionToCopyCondition(payload.condition),
            status: mapAccessionStatusToCopyStatus(payload.status),
            version: Number(copyRaw.version || 1) + 1,
            updatedByUid: actor.uid,
            updatedByName: actor.displayName.slice(0, 120),
            updatedAt: serverTimestamp(),
          })
        );
      }

      // Update aggregate status counts if status changed
      if (countersSnap.exists() && currentRecord.status !== payload.status) {
        const c = countersSnap.data();
        const availDelta =
          (payload.status === 'Available' ? 1 : 0) -
          (currentRecord.status === 'Available' ? 1 : 0);
        const issuedDelta =
          (payload.status === 'Issued' ? 1 : 0) -
          (currentRecord.status === 'Issued' ? 1 : 0);
        tx.set(
          countersRef,
          stripUndefined({
            ...c,
            totalAvailableAccessions: Math.max(0, Number(c.totalAvailableAccessions || 0) + availDelta),
            totalIssuedAccessions: Math.max(0, Number(c.totalIssuedAccessions || 0) + issuedDelta),
            updatedByUid: actor.uid,
            updatedByName: actor.displayName.slice(0, 120),
            updatedAt: serverTimestamp(),
          })
        );
      }

      // Write field-level audit diffs to immutable editHistory collection
      const diffPairs: Array<[string, string | undefined, string | undefined]> = [
        ['Book Name', currentRecord.bookTitle, cleanTitle],
        ['Kannada Book Name', currentRecord.bookTitleKannada, payload.bookTitleKannada?.trim()],
        ['Author Name', currentRecord.authorName, cleanAuthor],
        ['Kannada Author Name', currentRecord.authorNameKannada, payload.authorNameKannada?.trim()],
        ['DDC Number', currentRecord.ddc, payload.ddc?.trim()],
        ['Book Category', currentRecord.category, payload.category],
        ['Publisher', currentRecord.publisher, payload.publisher?.trim()],
        ['Edition', currentRecord.edition, payload.edition?.trim()],
        ['Year of Publication', currentRecord.publicationYear, payload.publicationYear?.trim()],
        ['ISBN', currentRecord.isbn, payload.isbn?.trim()],
        ['Language', currentRecord.language, payload.language],
        ['Shelf Location', currentRecord.shelfLocation, payload.shelfLocation?.trim()],
        ['Date of Accession', currentRecord.dateOfAccession, payload.dateOfAccession],
        ['Physical Condition', currentRecord.condition, payload.condition],
        ['Book Status', currentRecord.status, payload.status],
        ['Notes', currentRecord.notes, payload.notes?.trim()],
      ];

      let diffIndex = 0;
      const changedFields: string[] = [];
      for (const [label, prevVal, nextVal] of diffPairs) {
        const a = (prevVal || '').trim();
        const b = (nextVal || '').trim();
        if (a !== b) {
          changedFields.push(label);
          const entryId = `HIST-ACC-${accessionNumber}-${Date.now()}-${diffIndex++}`;
          tx.set(doc(db, 'editHistory', entryId), {
            id: entryId,
            scope: 'accession',
            recordId: `ACC-${accessionNumber}`,
            bookId: currentRecord.bookId,
            accessionNumber,
            bookTitle: cleanTitle.slice(0, 300),
            fieldChanged: label.slice(0, 120),
            previousValue: (a || 'Not recorded').slice(0, 500),
            newValue: (b || 'Not recorded').slice(0, 500),
            changeSource: forceOverwrite ? 'Conflict Override' : 'Single Edit',
            modifiedByUid: actor.uid,
            modifiedByName: actor.displayName.slice(0, 120),
            visibility: 'staff',
            createdAt: serverTimestamp(),
          });
        }
      }

      const actId = `ACT-ACC-EDIT-${accessionNumber}-${Date.now()}`;
      tx.set(doc(db, 'activities', actId), {
        id: actId,
        type: 'ACCESSION_EDIT',
        description: `Updated Accession No. ${accessionNumber} ("${cleanTitle}")${
          changedFields.length > 0 ? ` — ${changedFields.join(', ')}` : ''
        }`.slice(0, 500),
        actorUid: actor.uid,
        actorName: actor.displayName.slice(0, 120),
        visibility: 'staff',
        createdAt: serverTimestamp(),
      });

      return {
        record: {
          ...currentRecord,
          bookTitle: cleanTitle,
          bookTitleKannada: payload.bookTitleKannada?.trim() || undefined,
          authorName: cleanAuthor,
          authorNameKannada: payload.authorNameKannada?.trim() || undefined,
          ddc: payload.ddc?.trim() || undefined,
          category: payload.category || currentRecord.category,
          publisher: payload.publisher?.trim() || undefined,
          edition: payload.edition?.trim() || undefined,
          publicationYear: payload.publicationYear?.trim() || undefined,
          isbn: payload.isbn?.trim() || undefined,
          language: payload.language || currentRecord.language,
          shelfLocation: payload.shelfLocation?.trim() || undefined,
          dateOfAccession: payload.dateOfAccession || currentRecord.dateOfAccession,
          condition: payload.condition,
          status: payload.status,
          notes: payload.notes?.trim() || undefined,
          version: nextVersion,
          updatedByUid: actor.uid,
          updatedByName: actor.displayName,
          updatedAt: new Date().toISOString(),
        } as AccessionRecord,
      };
    });

    if ('conflict' in result && result.conflict) {
      return {
        ok: false,
        error: `This record was modified by ${result.conflict.updatedByName} since you opened it. Review their changes before saving.`,
        conflict: result.conflict,
      };
    }

    return { ok: true, record: result.record };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.startsWith('NOT_FOUND:')) {
      return { ok: false, error: msg.slice('NOT_FOUND:'.length) };
    }
    if (isPermissionDeniedError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, `accessionRecords/${accessionNumber}`);
    }
    return { ok: false, error: msg };
  }
}

export async function deleteAccessionRecordCloud(
  accessionNumber: number,
  actor: CloudActor
): Promise<{ ok: boolean; error?: string }> {
  const accRef = doc(db, 'accessionRecords', String(accessionNumber));
  const retiredRef = doc(db, 'accessionRetired', String(accessionNumber));
  const countersRef = doc(db, 'libraryMeta', 'counters');

  try {
    await runTransaction(db, async (tx) => {
      const [accSnap, countersSnap] = await Promise.all([tx.get(accRef), tx.get(countersRef)]);
      if (!accSnap.exists()) {
        throw new Error('NOT_FOUND:Accession record was already deleted.');
      }
      const rec = docToAccessionRecord(accSnap);
      if (rec.status === 'Issued') {
        throw new Error(
          `BLOCKED:Cannot delete Accession No. ${accessionNumber} while it is currently issued.`
        );
      }

      // Pillar 7 Atomicity: Create retired sentinel AND delete record in the exact same transaction
      tx.set(retiredRef, {
        accessionNumber,
        previousTitle: rec.bookTitle.slice(0, 300),
        retiredByUid: actor.uid,
        retiredByName: actor.displayName.slice(0, 120),
        visibility: 'library',
        retiredAt: serverTimestamp(),
      });
      tx.delete(accRef);

      const copyRef = doc(db, 'copies', rec.copyId);
      const copySnap = await tx.get(copyRef);
      if (copySnap.exists() && copySnap.data()?.status !== 'Issued') {
        tx.delete(copyRef);
      }

      if (countersSnap.exists()) {
        const c = countersSnap.data();
        tx.set(
          countersRef,
          stripUndefined({
            ...c,
            accessionSequenceLast: Math.max(Number(c.accessionSequenceLast || 0), accessionNumber),
            totalAccessions: Math.max(0, Number(c.totalAccessions || 1) - 1),
            totalAvailableAccessions: Math.max(
              0,
              Number(c.totalAvailableAccessions || 0) - (rec.status === 'Available' ? 1 : 0)
            ),
            retiredCount: Number(c.retiredCount || 0) + 1,
            updatedByUid: actor.uid,
            updatedByName: actor.displayName.slice(0, 120),
            updatedAt: serverTimestamp(),
          })
        );
      }

      const actId = `ACT-ACC-DEL-${accessionNumber}-${Date.now()}`;
      tx.set(doc(db, 'activities', actId), {
        id: actId,
        type: 'ACCESSION_DELETE',
        description: `Deleted Accession No. ${accessionNumber} ("${rec.bookTitle}"); number permanently retired.`.slice(0, 500),
        actorUid: actor.uid,
        actorName: actor.displayName.slice(0, 120),
        visibility: 'staff',
        createdAt: serverTimestamp(),
      });
    });

    return { ok: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.startsWith('NOT_FOUND:') || msg.startsWith('BLOCKED:')) {
      return { ok: false, error: msg.slice(msg.indexOf(':') + 1) };
    }
    if (isPermissionDeniedError(error)) {
      handleFirestoreError(error, OperationType.DELETE, `accessionRecords/${accessionNumber}`);
    }
    return { ok: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// Batched Bulk CSV / Excel Import (5,000+ Safe, Chunked Writes)
// -----------------------------------------------------------------------------

export async function bulkImportAccessionRecordsCloud(
  rows: Array<{
    rowNumber: number;
    payload: CreateAccessionPayload & {
      bookTitleKannada?: string;
      authorNameKannada?: string;
    };
  }>,
  fileName: string,
  actor: CloudActor,
  onProgress?: (done: number, total: number) => void
): Promise<BatchedImportResult> {
  const CHUNK_SIZE = 40; // ~120 writes per Firestore batch (well below 500-op Firestore limit)
  let importedCount = 0;
  let skippedCount = 0;
  const errors: BatchedImportResult['errors'] = [];

  const countersRef = doc(db, 'libraryMeta', 'counters');
  const countersSnap = await getDoc(countersRef);
  const countersData = countersSnap.exists() ? countersSnap.data() : null;
  let seqLast = Number(countersData?.accessionSequenceLast || 0);
  let nextBookId = Number(countersData?.nextBookId || 351);
  let totalBooks = Number(countersData?.totalBooks || 0);
  let totalAccessions = Number(countersData?.totalAccessions || 0);
  let totalAvailable = Number(countersData?.totalAvailableAccessions || 0);
  let totalIssued = Number(countersData?.totalIssuedAccessions || 0);
  const retiredCount = Number(countersData?.retiredCount || 0);

  const seenInImport = new Set<number>();

  for (let start = 0; start < rows.length; start += CHUNK_SIZE) {
    const chunk = rows.slice(start, start + CHUNK_SIZE);
    const batch = writeBatch(db);
    let chunkAccepted = 0;

    // Pre-check every explicit accession number in this chunk against Firestore in parallel
    const resolvedChunk: Array<{
      rowNumber: number;
      assignedNumber: number;
      payload: CreateAccessionPayload & {
        bookTitleKannada?: string;
        authorNameKannada?: string;
      };
    }> = [];

    for (const item of chunk) {
      const candidateNum =
        item.payload.customAccessionNumber !== undefined
          ? item.payload.customAccessionNumber
          : ++seqLast;

      if (seenInImport.has(candidateNum)) {
        skippedCount++;
        errors.push({
          rowNumber: item.rowNumber,
          accessionNumber: candidateNum,
          bookTitle: item.payload.bookTitle,
          reason: `Duplicate accession number ${candidateNum} within import batch.`,
        });
        continue;
      }

      const [existingAcc, existingRetired] = await Promise.all([
        getDoc(doc(db, 'accessionRecords', String(candidateNum))),
        getDoc(doc(db, 'accessionRetired', String(candidateNum))),
      ]);

      if (existingAcc.exists()) {
        skippedCount++;
        errors.push({
          rowNumber: item.rowNumber,
          accessionNumber: candidateNum,
          bookTitle: item.payload.bookTitle,
          reason: `Accession number ${candidateNum} already exists in the shared library register.`,
        });
        continue;
      }
      if (existingRetired.exists()) {
        skippedCount++;
        errors.push({
          rowNumber: item.rowNumber,
          accessionNumber: candidateNum,
          bookTitle: item.payload.bookTitle,
          reason: `Accession number ${candidateNum} was permanently retired and cannot be reused.`,
        });
        continue;
      }

      seenInImport.add(candidateNum);
      if (candidateNum > seqLast) seqLast = candidateNum;
      resolvedChunk.push({ rowNumber: item.rowNumber, assignedNumber: candidateNum, payload: item.payload });
    }

    for (const entry of resolvedChunk) {
      const { assignedNumber, payload } = entry;
      const cleanTitle = payload.bookTitle.trim();
      const cleanAuthor = payload.authorName.trim();
      const cleanDdc = (payload.ddc || '').trim();
      const dateOfAccession = (payload.dateOfAccession || '').trim() || todayIsoDate();
      const condition: AccessionCondition = payload.condition || 'Good';
      const status: AccessionBookStatus = payload.status || 'Available';
      const category = payload.category || inferCategory('', cleanDdc, cleanTitle);
      const language: BookLanguage =
        payload.language ||
        (/[\u0C80-\u0CFF]/.test(cleanTitle) ||
        Boolean(payload.bookTitleKannada?.trim()) ||
        category === 'Kannada Books'
          ? 'Kannada'
          : 'English');

      const targetBookId = payload.linkedBookId ?? nextBookId++;
      if (payload.linkedBookId === undefined) {
        totalBooks++;
        const newBook: BookTitle = {
          id: targetBookId,
          title: cleanTitle,
          titleKannada: payload.bookTitleKannada?.trim() || undefined,
          author: cleanAuthor,
          authorKannada: payload.authorNameKannada?.trim() || undefined,
          ddc: cleanDdc,
          category,
          language,
          publisher: payload.publisher?.trim() || undefined,
          edition: payload.edition?.trim() || undefined,
          publicationYear: payload.publicationYear?.trim() || undefined,
          isbn: payload.isbn?.trim() || undefined,
          localShelfLabel: payload.shelfLocation?.trim() || undefined,
          sourceSection: `Imported (${fileName})`.slice(0, 120),
          sourceEntriesCount: 1,
          copyCountVerified: true,
          verificationStatus:
            cleanAuthor.toLowerCase() === 'unknown' || !cleanDdc
              ? 'Needs physical book check'
              : 'Verified',
          notes: payload.notes?.trim() || undefined,
          addedAt: dateOfAccession,
        };
        batch.set(doc(db, 'books', String(targetBookId)), buildFirestoreBookDoc(newBook, actor, 1, true));
      }

      const copyId = `COPY-ACC-${assignedNumber}`;
      batch.set(
        doc(db, 'copies', copyId),
        stripUndefined({
          id: copyId,
          bookId: targetBookId,
          accessionNumber: String(assignedNumber),
          condition: mapAccessionConditionToCopyCondition(condition),
          status: mapAccessionStatusToCopyStatus(status),
          sourceNote: `Bulk imported (${fileName})`,
          visibility: 'library',
          version: 1,
          updatedByUid: actor.uid,
          updatedByName: actor.displayName.slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      batch.set(
        doc(db, 'accessionRecords', String(assignedNumber)),
        buildFirestoreAccessionDoc(
          {
            accessionNumber: assignedNumber,
            bookId: targetBookId,
            copyId,
            bookTitle: cleanTitle,
            bookTitleKannada: payload.bookTitleKannada,
            authorName: cleanAuthor,
            authorNameKannada: payload.authorNameKannada,
            ddc: cleanDdc || undefined,
            category,
            publisher: payload.publisher,
            edition: payload.edition,
            publicationYear: payload.publicationYear,
            isbn: payload.isbn,
            language,
            shelfLocation: payload.shelfLocation,
            dateOfAccession,
            condition,
            status,
            notes: payload.notes,
          },
          actor,
          1,
          true
        )
      );

      chunkAccepted++;
      totalAccessions++;
      if (status === 'Available') totalAvailable++;
      if (status === 'Issued') totalIssued++;
    }

    if (chunkAccepted > 0) {
      batch.set(
        countersRef,
        stripUndefined({
          visibility: 'library',
          accessionSequenceLast: seqLast,
          nextBookId,
          totalBooks,
          totalAccessions,
          totalAvailableAccessions: totalAvailable,
          totalIssuedAccessions: totalIssued,
          retiredCount,
          migrationCompletedAt: countersData?.migrationCompletedAt,
          migrationVersion: countersData?.migrationVersion,
          updatedByUid: actor.uid,
          updatedByName: actor.displayName.slice(0, 120),
          updatedAt: serverTimestamp(),
        })
      );

      try {
        await batch.commit();
        importedCount += chunkAccepted;
      } catch (error) {
        if (isPermissionDeniedError(error)) {
          handleFirestoreError(error, OperationType.WRITE, 'accessionRecords');
        }
        const reason = error instanceof Error ? error.message : 'Batch write failed.';
        for (const entry of resolvedChunk) {
          skippedCount++;
          errors.push({
            rowNumber: entry.rowNumber,
            accessionNumber: entry.assignedNumber,
            bookTitle: entry.payload.bookTitle,
            reason,
          });
        }
      }
    }

    onProgress?.(Math.min(start + chunk.length, rows.length), rows.length);
  }

  if (importedCount > 0) {
    try {
      const actBatch = writeBatch(db);
      const actId = `ACT-ACC-IMP-${Date.now()}`;
      actBatch.set(doc(db, 'activities', actId), {
        id: actId,
        type: 'ACCESSION_IMPORT',
        description: `Imported ${importedCount} accession records in batches from "${fileName}" (${skippedCount} skipped).`.slice(0, 500),
        actorUid: actor.uid,
        actorName: actor.displayName.slice(0, 120),
        visibility: 'staff',
        createdAt: serverTimestamp(),
      });
      await actBatch.commit();
    } catch {
      // Non-blocking activity log
    }
  }

  return { importedCount, skippedCount, errors };
}

// -----------------------------------------------------------------------------
// Cloud Catalogue Book Update with Optimistic Concurrency Conflict Detection
// -----------------------------------------------------------------------------

export async function upsertCatalogueBookCloud(
  book: BookTitle,
  expectedVersion: number | null,
  diffs: Array<{ fieldChanged: string; previousValue: string; newValue: string }>,
  actor: CloudActor,
  forceOverwrite = false
): Promise<CloudBookMutationResult> {
  const bookRef = doc(db, 'books', String(book.id));
  const countersRef = doc(db, 'libraryMeta', 'counters');

  try {
    const res = await runTransaction(db, async (tx) => {
      const [bookSnap, countersSnap] = await Promise.all([tx.get(bookRef), tx.get(countersRef)]);

      if (!bookSnap.exists()) {
        const docPayload = buildFirestoreBookDoc(book, actor, 1, true);
        tx.set(bookRef, docPayload);
        if (countersSnap.exists()) {
          const c = countersSnap.data();
          tx.set(
            countersRef,
            stripUndefined({
              ...c,
              nextBookId: Math.max(Number(c.nextBookId || 1), book.id + 1),
              totalBooks: Number(c.totalBooks || 0) + 1,
              updatedByUid: actor.uid,
              updatedByName: actor.displayName.slice(0, 120),
              updatedAt: serverTimestamp(),
            })
          );
        }
        return { book: { ...book, version: 1 } };
      }

      const raw = bookSnap.data();
      const serverBook = docToBookTitle(bookSnap);
      const serverVersion = Number(raw.version || 1);

      if (expectedVersion !== null && !forceOverwrite && serverVersion !== expectedVersion) {
        return {
          conflict: {
            recordLabel: `Book #${book.id} ("${serverBook.title}")`,
            clientVersion: expectedVersion,
            serverVersion,
            updatedByName: serverBook.updatedByName || 'Another librarian',
            updatedAt: serverBook.updatedAt || new Date().toISOString(),
            serverRecord: serverBook,
          } as EditConflictInfo<BookTitle>,
        };
      }

      const nextVersion = serverVersion + 1;
      tx.set(
        bookRef,
        buildFirestoreBookDoc(book, actor, nextVersion, false, {
          createdByUid: raw.createdByUid,
          createdByName: raw.createdByName,
          createdAt: raw.createdAt,
        })
      );

      diffs.forEach((d, idx) => {
        const entryId = `HIST-BOOK-${book.id}-${Date.now()}-${idx}`;
        tx.set(doc(db, 'editHistory', entryId), {
          id: entryId,
          scope: 'catalogue',
          recordId: `BOOK-${book.id}`,
          bookId: book.id,
          bookTitle: book.title.slice(0, 300),
          fieldChanged: d.fieldChanged.slice(0, 120),
          previousValue: (d.previousValue || 'Not available').slice(0, 500),
          newValue: (d.newValue || 'Not available').slice(0, 500),
          changeSource: forceOverwrite ? 'Conflict Override' : 'Single Edit',
          modifiedByUid: actor.uid,
          modifiedByName: actor.displayName.slice(0, 120),
          visibility: 'staff',
          createdAt: serverTimestamp(),
        });
      });

      return {
        book: {
          ...book,
          version: nextVersion,
          updatedByUid: actor.uid,
          updatedByName: actor.displayName,
          updatedAt: new Date().toISOString(),
        },
      };
    });

    if ('conflict' in res && res.conflict) {
      return {
        ok: false,
        error: `Book #${book.id} was modified by ${res.conflict.updatedByName} since you opened it.`,
        conflict: res.conflict,
      };
    }

    return { ok: true, book: res.book };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, `books/${book.id}`);
    }
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function syncIssueBookCloud(
  txRecord: IssueTransaction,
  copy: PhysicalCopy,
  actor: CloudActor
): Promise<void> {
  const txRef = doc(db, 'transactions', txRecord.id);
  const copyRef = doc(db, 'copies', copy.id);
  const accNum = parsePositiveAccessionInt(copy.accessionNumber);
  const accRef = accNum !== null ? doc(db, 'accessionRecords', String(accNum)) : null;
  const countersRef = doc(db, 'libraryMeta', 'counters');

  try {
    await runTransaction(db, async (tx) => {
      const [copySnap, accSnap, countersSnap] = await Promise.all([
        tx.get(copyRef),
        accRef ? tx.get(accRef) : Promise.resolve(null),
        tx.get(countersRef),
      ]);

      tx.set(
        txRef,
        stripUndefined({
          id: txRecord.id,
          bookId: txRecord.bookId,
          copyId: txRecord.copyId,
          studentId: txRecord.studentId,
          issueDate: txRecord.issueDate,
          dueDate: txRecord.dueDate,
          status: 'Issued',
          notes: clampStr(txRecord.notes, 500),
          visibility: 'staff',
          createdByUid: actor.uid,
          updatedByUid: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      if (copySnap.exists()) {
        const cRaw = copySnap.data();
        tx.set(
          copyRef,
          stripUndefined({
            ...cRaw,
            status: 'Issued',
            version: Number(cRaw.version || 1) + 1,
            updatedByUid: actor.uid,
            updatedByName: actor.displayName.slice(0, 120),
            updatedAt: serverTimestamp(),
          })
        );
      } else {
        tx.set(
          copyRef,
          stripUndefined({
            id: copy.id,
            bookId: copy.bookId,
            accessionNumber: copy.accessionNumber,
            condition: copy.condition,
            status: 'Issued',
            sourceNote: clampStr(copy.sourceNote, 240),
            visibility: 'library',
            version: 1,
            updatedByUid: actor.uid,
            updatedByName: actor.displayName.slice(0, 120),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      if (accRef && accSnap && accSnap.exists()) {
        const aRaw = accSnap.data();
        const aRec = docToAccessionRecord(accSnap);
        tx.set(
          accRef,
          buildFirestoreAccessionDoc(
            { ...aRec, status: 'Issued' },
            actor,
            Number(aRaw.version || 1) + 1,
            false,
            {
              createdByUid: aRaw.createdByUid,
              createdByName: aRaw.createdByName,
              createdAt: aRaw.createdAt,
            }
          )
        );
        if (countersSnap.exists() && aRec.status !== 'Issued') {
          const c = countersSnap.data();
          tx.set(
            countersRef,
            stripUndefined({
              ...c,
              totalAvailableAccessions: Math.max(
                0,
                Number(c.totalAvailableAccessions || 0) - (aRec.status === 'Available' ? 1 : 0)
              ),
              totalIssuedAccessions: Number(c.totalIssuedAccessions || 0) + 1,
              updatedByUid: actor.uid,
              updatedByName: actor.displayName.slice(0, 120),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
    });
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `transactions/${txRecord.id}`);
    }
    throw error;
  }
}

export async function syncReturnBookCloud(
  txRecord: IssueTransaction,
  returnDate: string,
  copy: PhysicalCopy | undefined,
  actor: CloudActor
): Promise<void> {
  const txRef = doc(db, 'transactions', txRecord.id);
  const copyRef = doc(db, 'copies', txRecord.copyId);
  const accNum = copy ? parsePositiveAccessionInt(copy.accessionNumber) : null;
  const accRef = accNum !== null ? doc(db, 'accessionRecords', String(accNum)) : null;
  const countersRef = doc(db, 'libraryMeta', 'counters');

  try {
    await runTransaction(db, async (tx) => {
      const [txSnap, copySnap, accSnap, countersSnap] = await Promise.all([
        tx.get(txRef),
        tx.get(copyRef),
        accRef ? tx.get(accRef) : Promise.resolve(null),
        tx.get(countersRef),
      ]);

      if (txSnap.exists()) {
        const tRaw = txSnap.data();
        tx.set(
          txRef,
          stripUndefined({
            ...tRaw,
            status: 'Returned',
            returnDate: returnDate || todayIsoDate(),
            updatedByUid: actor.uid,
            updatedAt: serverTimestamp(),
          })
        );
      }

      if (copySnap.exists()) {
        const cRaw = copySnap.data();
        tx.set(
          copyRef,
          stripUndefined({
            ...cRaw,
            status: 'Available',
            version: Number(cRaw.version || 1) + 1,
            updatedByUid: actor.uid,
            updatedByName: actor.displayName.slice(0, 120),
            updatedAt: serverTimestamp(),
          })
        );
      }

      if (accRef && accSnap && accSnap.exists()) {
        const aRaw = accSnap.data();
        const aRec = docToAccessionRecord(accSnap);
        tx.set(
          accRef,
          buildFirestoreAccessionDoc(
            { ...aRec, status: 'Available' },
            actor,
            Number(aRaw.version || 1) + 1,
            false,
            {
              createdByUid: aRaw.createdByUid,
              createdByName: aRaw.createdByName,
              createdAt: aRaw.createdAt,
            }
          )
        );
        if (countersSnap.exists() && aRec.status === 'Issued') {
          const c = countersSnap.data();
          tx.set(
            countersRef,
            stripUndefined({
              ...c,
              totalAvailableAccessions: Number(c.totalAvailableAccessions || 0) + 1,
              totalIssuedAccessions: Math.max(0, Number(c.totalIssuedAccessions || 1) - 1),
              updatedByUid: actor.uid,
              updatedByName: actor.displayName.slice(0, 120),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
    });
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, `transactions/${txRecord.id}`);
    }
    throw error;
  }
}

export async function syncStudentCloud(student: StudentMember, actor: CloudActor): Promise<void> {
  const ref = doc(db, 'students', student.id);
  try {
    const snap = await getDoc(ref);
    const batch = writeBatch(db);
    if (snap.exists()) {
      const existing = snap.data();
      batch.set(
        ref,
        stripUndefined({
          ...existing,
          name: student.name.trim().slice(0, 160),
          grade: student.grade.trim().slice(0, 60),
          contact: clampStr(student.contact, 120),
          updatedByUid: actor.uid,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      batch.set(
        ref,
        stripUndefined({
          id: student.id,
          name: student.name.trim().slice(0, 160),
          grade: student.grade.trim().slice(0, 60),
          contact: clampStr(student.contact, 120),
          registeredAt: student.registeredAt || todayIsoDate(),
          visibility: 'staff',
          createdByUid: actor.uid,
          updatedByUid: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    await batch.commit();
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `students/${student.id}`);
    }
  }
}

export async function syncExchangeCloud(exchange: ExchangeRequest, actor: CloudActor): Promise<void> {
  const ref = doc(db, 'exchanges', exchange.id);
  try {
    const snap = await getDoc(ref);
    const batch = writeBatch(db);
    if (snap.exists()) {
      const existing = snap.data();
      batch.set(
        ref,
        stripUndefined({
          ...existing,
          status: exchange.status,
          reviewedAt: clampStr(exchange.reviewedAt, 32),
          librarianNote: clampStr(exchange.librarianNote, 500),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      batch.set(
        ref,
        stripUndefined({
          id: exchange.id,
          type: exchange.type,
          bookTitle: exchange.bookTitle.trim().slice(0, 240),
          author: clampStr(exchange.author, 200),
          category: exchange.category,
          offeredInReturn: clampStr(exchange.offeredInReturn, 240),
          contributorName: exchange.contributorName.trim().slice(0, 120),
          contributorGrade: exchange.contributorGrade.trim().slice(0, 60),
          condition: exchange.condition,
          status: exchange.status,
          submittedAt: exchange.submittedAt || todayIsoDate(),
          reviewedAt: clampStr(exchange.reviewedAt, 32),
          librarianNote: clampStr(exchange.librarianNote, 500),
          submittedByUid: actor.uid,
          visibility: 'library',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    await batch.commit();
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `exchanges/${exchange.id}`);
    }
  }
}

export async function fetchStaffOperationalCollectionsCloud(): Promise<{
  students: StudentMember[];
  transactions: IssueTransaction[];
  exchanges: ExchangeRequest[];
  activities: ActivityLogItem[];
  editHistory: BookEditHistoryEntry[];
}> {
  try {
    const [studSnap, txSnap, excSnap, actSnap, histSnap] = await Promise.all([
      getDocs(query(collection(db, 'students'), where('visibility', '==', 'staff'), limit(500))),
      getDocs(query(collection(db, 'transactions'), where('visibility', '==', 'staff'), limit(500))),
      getDocs(query(collection(db, 'exchanges'), where('visibility', '==', 'library'), limit(200))),
      getDocs(query(collection(db, 'activities'), where('visibility', '==', 'staff'), limit(50))),
      getDocs(
        query(
          collection(db, 'editHistory'),
          where('visibility', '==', 'staff'),
          where('scope', '==', 'catalogue'),
          limit(100)
        )
      ),
    ]);

    return {
      students: studSnap.docs.map((d) => {
        const v = d.data();
        return {
          id: String(v.id || d.id),
          name: String(v.name || ''),
          grade: String(v.grade || ''),
          contact: v.contact ? String(v.contact) : '',
          registeredAt: String(v.registeredAt || todayIsoDate()),
          isDemo: false,
        };
      }),
      transactions: txSnap.docs.map((d) => {
        const v = d.data();
        return {
          id: String(v.id || d.id),
          bookId: Number(v.bookId || 0),
          copyId: String(v.copyId || ''),
          studentId: String(v.studentId || ''),
          issueDate: String(v.issueDate || ''),
          dueDate: String(v.dueDate || ''),
          returnDate: v.returnDate ? String(v.returnDate) : undefined,
          status: (v.status as 'Issued' | 'Returned') || 'Issued',
          notes: v.notes ? String(v.notes) : undefined,
          isDemo: false,
        };
      }),
      exchanges: excSnap.docs.map((d) => {
        const v = d.data();
        return {
          id: String(v.id || d.id),
          type: (v.type as ExchangeRequest['type']) || 'Donation',
          bookTitle: String(v.bookTitle || ''),
          author: v.author ? String(v.author) : '',
          category: (v.category as BookCategory) || 'Others',
          offeredInReturn: v.offeredInReturn ? String(v.offeredInReturn) : undefined,
          contributorName: String(v.contributorName || ''),
          contributorGrade: String(v.contributorGrade || ''),
          condition: (v.condition as ExchangeRequest['condition']) || 'Good',
          status: (v.status as ExchangeRequest['status']) || 'Pending',
          submittedAt: String(v.submittedAt || todayIsoDate()),
          reviewedAt: v.reviewedAt ? String(v.reviewedAt) : undefined,
          librarianNote: v.librarianNote ? String(v.librarianNote) : undefined,
          isDemo: false,
        };
      }),
      activities: actSnap.docs
        .map((d) => {
          const v = d.data();
          return {
            id: String(v.id || d.id),
            timestamp: tsToIso(v.createdAt),
            type: (v.type as ActivityLogItem['type']) || 'CATALOGUE_EDIT',
            description: String(v.description || ''),
          };
        })
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
      editHistory: histSnap.docs
        .map((d) => {
          const v = d.data();
          return {
            id: String(v.id || d.id),
            bookId: Number(v.bookId || 0),
            bookTitle: String(v.bookTitle || ''),
            fieldChanged: String(v.fieldChanged || ''),
            previousValue: String(v.previousValue || ''),
            newValue: String(v.newValue || ''),
            changedAt: tsToIso(v.createdAt),
            changeSource: (v.changeSource as BookEditHistoryEntry['changeSource']) || 'Single Edit',
          };
        })
        .sort((a, b) => b.changedAt.localeCompare(a.changedAt)),
    };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      handleFirestoreError(error, OperationType.LIST, 'students');
    }
    return { students: [], transactions: [], exchanges: [], activities: [], editHistory: [] };
  }
}

export async function fetchCopiesForBookIdsCloud(bookIds: number[]): Promise<PhysicalCopy[]> {
  if (bookIds.length === 0) return [];
  const results: PhysicalCopy[] = [];
  // Firestore 'in' queries accept up to 30 values per query
  for (let i = 0; i < bookIds.length; i += 30) {
    const slice = bookIds.slice(i, i + 30);
    const snap = await getDocs(
      query(
        collection(db, 'copies'),
        where('visibility', '==', 'library'),
        where('bookId', 'in', slice),
        limit(300)
      )
    );
    snap.docs.forEach((d) => {
      const v = d.data();
      results.push({
        id: String(v.id || d.id),
        bookId: Number(v.bookId || 0),
        accessionNumber: String(v.accessionNumber || ''),
        condition: (v.condition as CopyCondition) || 'Good',
        status: (v.status as CopyStatus) || 'Available',
        sourceNote: v.sourceNote ? String(v.sourceNote) : undefined,
        isDemo: false,
      });
    });
  }
  return results;
}
