import {
  CATALOGUE_FINAL_VERIFICATION_FLAG_KEY,
  CATALOGUE_FINAL_VERIFICATION_VERSION,
  CATALOGUE_RESEARCH_MIGRATION_FLAG_KEY,
  CATALOGUE_RESEARCH_MIGRATION_VERSION,
  RESEARCH_DATE,
  buildPhysicalInspectionPlan,
  getResearchPatchForBook,
} from '../constants/bibliographicResearch';
import {
  CATALOGUE_135_MIGRATION_FLAG_KEY,
  CATALOGUE_135_MIGRATION_VERSION,
  SUPPLIED_135_CATALOGUE_RECORDS,
} from '../constants/catalogue135';
import {
  CATALOGUE_MIGRATION_FLAG_KEY,
  CATALOGUE_MIGRATION_VERSION,
  SuppliedBookRow,
  VERIFIED_IMPORT_DATE,
  VERIFIED_SHELF_BOOK_RECORDS,
} from '../constants/libraryCatalogue';
import {
  BookEditHistoryEntry,
  BookTitle,
  LibraryState,
  PhysicalCopy,
  VerificationStatus,
} from '../types/library';
import {
  hasCompletedDuplicateAuditMigration,
  markDuplicateAuditMigrationCompleted,
  markPendingDuplicatePairsAwaitingVerification,
  runInitialDuplicateAuditOnState,
} from './duplicateAuditService';

function makeRecordKey(row: SuppliedBookRow): string {
  const normTitle = row.title.trim().toLowerCase().replace(/\s+/g, ' ');
  const normAuthor = row.author.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${normTitle}||${normAuthor}||${row.ddc.trim()}`;
}

export function hasCompletedCatalogueMigration(): boolean {
  try {
    return window.localStorage.getItem(CATALOGUE_MIGRATION_FLAG_KEY) === CATALOGUE_MIGRATION_VERSION;
  } catch {
    return false;
  }
}

export function markCatalogueMigrationCompleted(): void {
  try {
    window.localStorage.setItem(
      CATALOGUE_MIGRATION_FLAG_KEY,
      CATALOGUE_MIGRATION_VERSION
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function hasCompleted135CatalogueMigration(): boolean {
  try {
    return (
      window.localStorage.getItem(CATALOGUE_135_MIGRATION_FLAG_KEY) ===
      CATALOGUE_135_MIGRATION_VERSION
    );
  } catch {
    return false;
  }
}

export function mark135CatalogueMigrationCompleted(): void {
  try {
    window.localStorage.setItem(
      CATALOGUE_135_MIGRATION_FLAG_KEY,
      CATALOGUE_135_MIGRATION_VERSION
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function hasCompletedResearchMigration(): boolean {
  try {
    return (
      window.localStorage.getItem(CATALOGUE_RESEARCH_MIGRATION_FLAG_KEY) ===
      CATALOGUE_RESEARCH_MIGRATION_VERSION
    );
  } catch {
    return false;
  }
}

export function markResearchMigrationCompleted(): void {
  try {
    window.localStorage.setItem(
      CATALOGUE_RESEARCH_MIGRATION_FLAG_KEY,
      CATALOGUE_RESEARCH_MIGRATION_VERSION
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function hasCompletedFinalVerificationMigration(): boolean {
  try {
    return (
      window.localStorage.getItem(CATALOGUE_FINAL_VERIFICATION_FLAG_KEY) ===
      CATALOGUE_FINAL_VERIFICATION_VERSION
    );
  } catch {
    return false;
  }
}

export function markFinalVerificationMigrationCompleted(): void {
  try {
    window.localStorage.setItem(
      CATALOGUE_FINAL_VERIFICATION_FLAG_KEY,
      CATALOGUE_FINAL_VERIFICATION_VERSION
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function markAllCatalogueMigrationsCompleted(): void {
  markCatalogueMigrationCompleted();
  mark135CatalogueMigrationCompleted();
  markResearchMigrationCompleted();
  markDuplicateAuditMigrationCompleted();
  markFinalVerificationMigrationCompleted();
}

const KNOWN_SEEDED_AUTHOR_CORRECTIONS = new Set([
  'Richard Head',
  'Jackie Gaff',
  'Robert L. Stevenson',
  'Martin L. Keen',
]);

function makeResearchHistoryEntry(
  bookId: number,
  bookTitle: string,
  fieldChanged: string,
  previousValue: string,
  newValue: string
): BookEditHistoryEntry {
  return {
    id: `EDIT-RES-${bookId}-${fieldChanged.replace(/\s+/g, '')}-${Math.random()
      .toString(36)
      .slice(2, 6)}`,
    bookId,
    bookTitle,
    fieldChanged,
    previousValue: previousValue || 'Not available',
    newValue: newValue || 'Not available',
    changedAt: `${RESEARCH_DATE}T12:00:00.000Z`,
    changeSource: 'Bibliographic Research',
  };
}

export interface ApplyResearchPatchOptions {
  isV5Refresh?: boolean;
  manuallyEditedFields?: Set<string>;
}

export function applyBibliographicResearchPatch(
  book: BookTitle,
  historyCollector?: BookEditHistoryEntry[],
  options?: ApplyResearchPatchOptions
): BookTitle {
  const patch = getResearchPatchForBook(book);
  const edited = options?.manuallyEditedFields;
  const isV5Refresh = Boolean(options?.isV5Refresh);

  let nextTitle = book.title;
  let nextOriginalRegisterTitle = book.originalRegisterTitle;
  if (patch.title && patch.title !== book.title && !edited?.has('Book Title')) {
    nextOriginalRegisterTitle = book.originalRegisterTitle || book.title;
    nextTitle = patch.title;
    if (historyCollector) {
      historyCollector.push(
        makeResearchHistoryEntry(book.id, nextTitle, 'Book Title', book.title, patch.title)
      );
    }
  }

  const currentAuthor = book.author.trim();
  const isUnverifiedRawAuthor =
    !currentAuthor ||
    currentAuthor === 'Author to be confirmed' ||
    currentAuthor.includes('(provisional)') ||
    KNOWN_SEEDED_AUTHOR_CORRECTIONS.has(currentAuthor);

  let nextAuthor = book.author;
  const canUpdateAuthor =
    patch.author &&
    patch.author !== currentAuthor &&
    !edited?.has('Author Name') &&
    (isUnverifiedRawAuthor || isV5Refresh);

  if (canUpdateAuthor && patch.author) {
    nextAuthor = patch.author;
    if (historyCollector && currentAuthor && currentAuthor !== 'Author to be confirmed') {
      historyCollector.push(
        makeResearchHistoryEntry(book.id, nextTitle, 'Author Name', currentAuthor, patch.author)
      );
    }
  }

  let nextDdc = book.ddc;
  let nextPreviousDdc = book.previousDdc;
  if (
    patch.ddc &&
    patch.ddc !== book.ddc &&
    !edited?.has('DDC Classification Number') &&
    (!patch.previousDdc || book.ddc === patch.previousDdc || isV5Refresh)
  ) {
    if (book.ddc.trim()) {
      nextPreviousDdc = book.previousDdc || book.ddc;
    }
    nextDdc = patch.ddc;
    if (historyCollector) {
      historyCollector.push(
        makeResearchHistoryEntry(
          book.id,
          nextTitle,
          'DDC Classification Number',
          book.ddc || 'Blank (unclassified)',
          patch.ddc
        )
      );
    }
  } else if (patch.previousDdc && !nextPreviousDdc && book.ddc === patch.ddc) {
    nextPreviousDdc = patch.previousDdc;
  }

  let nextCategory = book.category;
  if (patch.category && patch.category !== book.category && !edited?.has('Category')) {
    nextCategory = patch.category;
    if (historyCollector) {
      historyCollector.push(
        makeResearchHistoryEntry(book.id, nextTitle, 'Category', book.category, patch.category)
      );
    }
  }

  const nextCoAuthors = edited?.has('Co-Authors')
    ? book.coAuthors
    : isV5Refresh
    ? patch.coAuthors ?? book.coAuthors
    : book.coAuthors || patch.coAuthors;
  const nextEditor = edited?.has('Editor')
    ? book.editor
    : isV5Refresh
    ? patch.editor ?? book.editor
    : book.editor || patch.editor;
  const nextIllustrator = edited?.has('Illustrator')
    ? book.illustrator
    : isV5Refresh
    ? patch.illustrator ?? book.illustrator
    : book.illustrator || patch.illustrator;
  const nextTranslator = edited?.has('Translator')
    ? book.translator
    : isV5Refresh
    ? patch.translator ?? book.translator
    : book.translator || patch.translator;
  const nextPublisher = edited?.has('Publisher')
    ? book.publisher
    : isV5Refresh
    ? patch.publisher ?? book.publisher
    : book.publisher || patch.publisher;
  const nextSeries = edited?.has('Series')
    ? book.series
    : isV5Refresh
    ? patch.series ?? book.series
    : book.series || patch.series;
  const nextIsbn = edited?.has('ISBN')
    ? book.isbn
    : isV5Refresh
    ? patch.isbn ?? book.isbn
    : book.isbn || patch.isbn;
  const nextEdition = edited?.has('Edition')
    ? book.edition
    : isV5Refresh
    ? patch.edition ?? book.edition
    : book.edition || patch.edition;
  const nextPublicationYear = edited?.has('Publication Year')
    ? book.publicationYear
    : isV5Refresh
    ? patch.publicationYear ?? book.publicationYear
    : book.publicationYear || patch.publicationYear;
  const nextRecommendedDdc = isV5Refresh
    ? patch.recommendedDdc ?? book.recommendedDdc
    : book.recommendedDdc || patch.recommendedDdc;

  const hasIncompleteTitle = edited?.has('Book Title')
    ? (nextTitle.includes('...') && !/^it's me\b/i.test(nextTitle)) ||
      /unreadable title/i.test(nextTitle)
    : patch.hasIncompleteTitle ??
      ((nextTitle.includes('...') && !/^it's me\b/i.test(nextTitle)) ||
        /unreadable title/i.test(nextTitle));

  const nextAuthorVerificationStatus = edited?.has('Author Verification Status')
    ? book.authorVerificationStatus || patch.authorVerificationStatus
    : patch.authorVerificationStatus;

  const nextDdcVerificationStatus = edited?.has('DDC Verification Status')
    ? book.ddcVerificationStatus || patch.ddcVerificationStatus
    : patch.ddcVerificationStatus;

  const needsDuplicateReview = Boolean(book.needsDuplicateReview || patch.needsDuplicateReview);

  const requiresPhysicalInspection = edited?.has('Verification Status')
    ? book.verificationStatus === 'Needs physical book check'
    : patch.requiresPhysicalInspection ??
      (hasIncompleteTitle ||
        patch.verificationStatus === 'Needs physical book check' ||
        nextAuthorVerificationStatus === 'Needs physical book check' ||
        nextAuthorVerificationStatus === 'Unidentified');

  let nextVerificationStatus = edited?.has('Verification Status')
    ? book.verificationStatus
    : book.verificationStatus === 'Potential Duplicate – Manual Review' && needsDuplicateReview
    ? 'Potential Duplicate – Manual Review'
    : patch.verificationStatus;

  if (!edited?.has('Verification Status')) {
    if (
      nextVerificationStatus !== 'Potential Duplicate – Manual Review' &&
      (hasIncompleteTitle || requiresPhysicalInspection || needsDuplicateReview) &&
      nextVerificationStatus === 'Verified'
    ) {
      nextVerificationStatus = 'Needs physical book check';
    }
  }

  const nextResearchCitations =
    isV5Refresh || !book.researchCitations || book.researchCitations.length === 0
      ? patch.researchCitations
      : book.researchCitations;
  const nextResearchDate = isV5Refresh ? RESEARCH_DATE : book.researchDate || RESEARCH_DATE;
  const nextResearchConfidence = isV5Refresh
    ? patch.researchConfidence
    : book.researchConfidence || patch.researchConfidence;
  const nextResearchNotes = isV5Refresh
    ? patch.researchNotes
    : book.researchNotes || patch.researchNotes;

  const candidateBook: BookTitle = {
    ...book,
    title: nextTitle,
    originalRegisterTitle: nextOriginalRegisterTitle,
    author: nextAuthor,
    coAuthors: nextCoAuthors,
    editor: nextEditor,
    illustrator: nextIllustrator,
    translator: nextTranslator,
    ddc: nextDdc,
    previousDdc: nextPreviousDdc,
    recommendedDdc: nextRecommendedDdc,
    category: nextCategory,
    publisher: nextPublisher,
    series: nextSeries,
    isbn: nextIsbn,
    edition: nextEdition,
    publicationYear: nextPublicationYear,
    needsDuplicateReview,
    verificationStatus: nextVerificationStatus,
    authorVerificationStatus: nextAuthorVerificationStatus,
    ddcVerificationStatus: nextDdcVerificationStatus,
    hasIncompleteTitle,
    requiresPhysicalInspection,
    researchCitations: nextResearchCitations,
    researchDate: nextResearchDate,
    researchConfidence: nextResearchConfidence,
    researchNotes: nextResearchNotes,
    physicalCheckMissing: patch.physicalCheckMissing,
    physicalCheckAction: patch.physicalCheckAction,
    physicalCheckRequiredPages: patch.physicalCheckRequiredPages,
  };

  if (requiresPhysicalInspection) {
    const plan = buildPhysicalInspectionPlan(candidateBook);
    candidateBook.physicalCheckMissing = patch.physicalCheckMissing || plan.missingInfo;
    candidateBook.physicalCheckAction = patch.physicalCheckAction || plan.exactCheckRequired;
    candidateBook.physicalCheckRequiredPages =
      patch.physicalCheckRequiredPages || plan.requiredPages;
  } else {
    candidateBook.physicalCheckMissing = undefined;
    candidateBook.physicalCheckAction = undefined;
    candidateBook.physicalCheckRequiredPages = undefined;
  }

  return candidateBook;
}

function build135CatalogueBooks(startingId: number): BookTitle[] {
  let nextId = startingId;
  return SUPPLIED_135_CATALOGUE_RECORDS.map((row) => ({
    id: nextId++,
    bookNumber: row.bookNumber,
    title: row.title,
    author: row.author,
    ddc: row.ddc,
    category: row.category,
    language: 'English',
    publisher: row.publisher || undefined,
    series: row.series || undefined,
    sourceSection: row.sourceSection,
    sourceEntriesCount: 1,
    copyCountVerified: false,
    copyVerificationNote:
      'Copy count & physical shelf check pending (DDC/attribution provisional)',
    verificationStatus: row.verificationStatus,
    notes: row.notes,
    addedAt: VERIFIED_IMPORT_DATE,
    isDemo: false,
  }));
}

export function buildVerifiedShelfBooksOnly(): {
  books: BookTitle[];
  copies: PhysicalCopy[];
  totalVolumeRecords: number;
  totalDuplicateEntries: number;
} {
  const grouped = new Map<string, SuppliedBookRow[]>();

  for (const row of VERIFIED_SHELF_BOOK_RECORDS) {
    const key = makeRecordKey(row);
    const arr = grouped.get(key) || [];
    arr.push(row);
    grouped.set(key, arr);
  }

  const books: BookTitle[] = [];
  const copies: PhysicalCopy[] = [];
  let nextBookId = 1;
  let totalVolumeRecords = 0;
  let totalDuplicateEntries = 0;

  for (const rows of grouped.values()) {
    const primary = rows[0];
    const id = nextBookId++;
    const count = rows.length;
    if (count > 1) {
      totalDuplicateEntries += count - 1;
    }
    if (primary.setName || primary.volumeNumber) {
      totalVolumeRecords++;
    }

    const distinctSections = Array.from(new Set(rows.map((r) => r.sourceSection)));
    const isCrossSection = distinctSections.length > 1;
    const isTreasureVariant =
      primary.title.toLowerCase() === 'treasure island' &&
      primary.author === 'Robert L. Stevenson';

    let verificationStatus: VerificationStatus = 'Verified';
    let copyVerificationNote = 'Copy count needs verification';
    let needsDuplicateReview = false;

    if (primary.partialTitle || !primary.author || isCrossSection || isTreasureVariant) {
      verificationStatus =
        primary.partialTitle || isCrossSection || isTreasureVariant
          ? 'Needs verification'
          : 'Partial record';
    }

    if (isCrossSection) {
      needsDuplicateReview = true;
      copyVerificationNote = `Appears in multiple sections (${distinctSections.join(
        ' & '
      )}) — copy relationship needs verification`;
    } else if (isTreasureVariant) {
      needsDuplicateReview = true;
      copyVerificationNote =
        'Author variant ("Robert L. Stevenson") — verify if distinct edition or duplicate of Robert Louis Stevenson';
    } else if (count > 1) {
      copyVerificationNote = `${count} entries recorded in ${primary.sourceSection} — physical copy count & shelf status need verification`;
    }

    const combinedNotes = Array.from(
      new Set(rows.map((r) => r.notes).filter((n): n is string => Boolean(n)))
    ).join(' | ');

    const book: BookTitle = {
      id,
      title: primary.title,
      author: primary.author,
      ddc: primary.ddc,
      category: primary.category,
      language: primary.language,
      setName: primary.setName,
      volumeNumber: primary.volumeNumber,
      volumeSubtitle: primary.volumeSubtitle,
      localShelfLabel: primary.localShelfLabel,
      knownOtherVolumes: primary.knownOtherVolumes,
      sourceSection: distinctSections.join(' · '),
      sourceEntriesCount: count,
      copyCountVerified: false,
      copyVerificationNote,
      needsDuplicateReview,
      verificationStatus,
      notes: combinedNotes || undefined,
      addedAt: VERIFIED_IMPORT_DATE,
      isDemo: false,
    };

    books.push(book);

    if (count > 1) {
      rows.forEach((r, idx) => {
        copies.push({
          id: `SRC-COPY-${id}-${idx + 1}`,
          bookId: id,
          accessionNumber: '',
          condition: 'Unverified',
          status: 'Unverified',
          sourceNote: `Source entry #${idx + 1} (${r.sourceSection})`,
          isDemo: false,
        });
      });
    }
  }

  return { books, copies, totalVolumeRecords, totalDuplicateEntries };
}

export function buildInitialLibraryState(): LibraryState {
  const shelf = buildVerifiedShelfBooksOnly();
  const catalogue135Books = build135CatalogueBooks(shelf.books.length + 1);
  const researchHistory: BookEditHistoryEntry[] = [];
  const allBooks = [...shelf.books, ...catalogue135Books].map((book) =>
    applyBibliographicResearchPatch(book, researchHistory)
  );

  const preAuditState: LibraryState = {
    books: allBooks,
    copies: shelf.copies,
    students: [],
    transactions: [],
    exchanges: [],
    editHistory: researchHistory,
    importAuditMeta: {
      totalSuppliedRows:
        VERIFIED_SHELF_BOOK_RECORDS.length + SUPPLIED_135_CATALOGUE_RECORDS.length,
      totalVolumeRecords: shelf.totalVolumeRecords,
      totalDuplicateEntries: shelf.totalDuplicateEntries,
      lastUpdatedAt: new Date().toISOString(),
    },
    lastImportedFileName:
      "St. Dominic's Verified Shelf Collection + 135-Book Science & General Catalogue (Bibliographically Researched)",
    lastImportedAt: new Date().toISOString(),
    activities: [
      {
        id: `ACT-VERIFIED-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'CATALOGUE_IMPORT',
        description: `Populated catalogue with ${allBooks.length} records (${shelf.books.length} shelf entries + ${catalogue135Books.length} numbered Science & General records) enriched with bibliographic research & source citations.`,
      },
    ],
  };

  return runInitialDuplicateAuditOnState(preAuditState);
}

/**
 * Performs idempotent one-time migrations on initial load:
 * - v1: Ensures initial verified shelf collection is loaded (preserving custom records)
 * - v2: Imports all 135 supplied records (Book Numbers 1–135) WITHOUT deleting any existing records.
 * - v3: Enriches all existing catalogue records with verified bibliographic research, source citations, and DDC/author corrections.
 */
export function runInitialCatalogueMigration(currentState: LibraryState): {
  state: LibraryState;
  migrated: boolean;
} {
  let workingState = currentState;
  let didMigrate = false;

  if (!hasCompletedCatalogueMigration()) {
    const shelf = buildVerifiedShelfBooksOnly();
    const nonDemoExistingBooks = workingState.books.filter(
      (b) => !b.isDemo && !shelf.books.some((vb) => makeKeyForBook(vb) === makeKeyForBook(b))
    );

    let nextId = shelf.books.length + 1;
    const renumberedCustomBooks: BookTitle[] = [];
    const oldIdToNewId = new Map<number, number>();

    for (const book of nonDemoExistingBooks) {
      const newId = nextId++;
      oldIdToNewId.set(book.id, newId);
      renumberedCustomBooks.push({
        ...book,
        id: newId,
        language: book.language || (book.category === 'Kannada Books' ? 'Kannada' : 'English'),
        sourceEntriesCount: book.sourceEntriesCount || 1,
      });
    }

    const nonDemoCustomBookIds = new Set(nonDemoExistingBooks.map((b) => b.id));
    const customCopies = workingState.copies
      .filter((c) => !c.isDemo && nonDemoCustomBookIds.has(c.bookId))
      .map((c) => ({
        ...c,
        bookId: oldIdToNewId.get(c.bookId) ?? c.bookId,
      }));

    const preservedStudents = workingState.students.filter((s) => !s.isDemo);
    const preservedTransactions = workingState.transactions
      .filter((t) => !t.isDemo && nonDemoCustomBookIds.has(t.bookId))
      .map((t) => ({
        ...t,
        bookId: oldIdToNewId.get(t.bookId) ?? t.bookId,
      }));
    const preservedExchanges = workingState.exchanges.filter((e) => !e.isDemo);

    workingState = {
      ...workingState,
      books: [...shelf.books, ...renumberedCustomBooks],
      copies: [...shelf.copies, ...customCopies],
      students: preservedStudents,
      transactions: preservedTransactions,
      exchanges: preservedExchanges,
      editHistory: Array.isArray(workingState.editHistory) ? workingState.editHistory : [],
      importAuditMeta: {
        totalSuppliedRows: VERIFIED_SHELF_BOOK_RECORDS.length,
        totalVolumeRecords: shelf.totalVolumeRecords,
        totalDuplicateEntries: shelf.totalDuplicateEntries,
        lastUpdatedAt: new Date().toISOString(),
      },
      activities: [
        {
          id: `ACT-SHELF-${Date.now()}`,
          timestamp: new Date().toISOString(),
          type: 'CATALOGUE_IMPORT' as const,
          description: `Loaded ${shelf.books.length} verified shelf titles (${shelf.totalVolumeRecords} set volumes preserved).`,
        },
        ...workingState.activities.slice(0, 20),
      ].slice(0, 50),
    };

    markCatalogueMigrationCompleted();
    didMigrate = true;
  }

  if (!hasCompleted135CatalogueMigration()) {
    const existingBookNumbers = new Set(
      workingState.books
        .map((b) => b.bookNumber)
        .filter((n): n is number => typeof n === 'number')
    );

    const maxExistingId =
      workingState.books.length > 0
        ? Math.max(...workingState.books.map((b) => b.id))
        : 0;

    const toImport = build135CatalogueBooks(maxExistingId + 1).filter(
      (b) => b.bookNumber === undefined || !existingBookNumbers.has(b.bookNumber)
    );

    if (toImport.length > 0) {
      workingState = {
        ...workingState,
        books: [...workingState.books, ...toImport],
        importAuditMeta: {
          totalSuppliedRows:
            (workingState.importAuditMeta?.totalSuppliedRows || workingState.books.length) +
            toImport.length,
          totalVolumeRecords: workingState.importAuditMeta?.totalVolumeRecords || 0,
          totalDuplicateEntries: workingState.importAuditMeta?.totalDuplicateEntries || 0,
          lastUpdatedAt: new Date().toISOString(),
        },
        lastImportedFileName:
          "St. Dominic's 135-Book Science, Series & General Knowledge Catalogue",
        lastImportedAt: new Date().toISOString(),
        activities: [
          {
            id: `ACT-135-${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'CATALOGUE_IMPORT' as const,
            description: `Imported ${toImport.length} catalogue records (Book No. 1–135) while preserving all ${workingState.books.length} existing records.`,
          },
          ...workingState.activities,
        ].slice(0, 50),
      };
      didMigrate = true;
    }

    mark135CatalogueMigrationCompleted();
  }

  let ranResearchInThisPass = false;

  if (!hasCompletedResearchMigration()) {
    const researchHistory: BookEditHistoryEntry[] = [];
    const enrichedBooks = workingState.books.map((book) =>
      applyBibliographicResearchPatch(book, researchHistory)
    );

    workingState = {
      ...workingState,
      books: enrichedBooks,
      editHistory: [...researchHistory, ...(workingState.editHistory || [])].slice(0, 250),
      activities: [
        {
          id: `ACT-RES-${Date.now()}`,
          timestamp: new Date().toISOString(),
          type: 'CATALOGUE_EDIT' as const,
          description: `Completed bibliographic research audit across ${enrichedBooks.length} catalogue records (${researchHistory.length} author/DDC corrections logged).`,
        },
        ...workingState.activities,
      ].slice(0, 50),
    };

    markResearchMigrationCompleted();
    ranResearchInThisPass = true;
    didMigrate = true;
  }

  if (!hasCompletedDuplicateAuditMigration()) {
    workingState = runInitialDuplicateAuditOnState(workingState);
    markDuplicateAuditMigrationCompleted();
    didMigrate = true;
  }

  if (!hasCompletedFinalVerificationMigration()) {
    if (!ranResearchInThisPass) {
      const manualEditsByBookId = new Map<number, Set<string>>();
      for (const entry of workingState.editHistory || []) {
        if (entry.changeSource === 'Single Edit' || entry.changeSource === 'Bulk Edit') {
          const set = manualEditsByBookId.get(entry.bookId) || new Set<string>();
          set.add(entry.fieldChanged);
          manualEditsByBookId.set(entry.bookId, set);
        }
      }

      const finalVerificationHistory: BookEditHistoryEntry[] = [];
      const updatedBooks = workingState.books.map((book) =>
        applyBibliographicResearchPatch(book, finalVerificationHistory, {
          isV5Refresh: true,
          manuallyEditedFields: manualEditsByBookId.get(book.id),
        })
      );

      workingState = markPendingDuplicatePairsAwaitingVerification({
        ...workingState,
        books: updatedBooks,
        editHistory: [...finalVerificationHistory, ...(workingState.editHistory || [])].slice(
          0,
          250
        ),
        activities: [
          {
            id: `ACT-FINAL-VER-${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'CATALOGUE_EDIT' as const,
            description: `Completed final bibliographic verification pass across ${updatedBooks.length} records (${finalVerificationHistory.length} title, author, category & DDC refinements logged; unresolved duplicate pairs kept intact as Awaiting Physical Verification).`,
          },
          ...workingState.activities,
        ].slice(0, 50),
      });
      didMigrate = true;
    } else {
      workingState = markPendingDuplicatePairsAwaitingVerification(workingState);
      didMigrate = true;
    }

    markFinalVerificationMigrationCompleted();
  }

  return { state: workingState, migrated: didMigrate };
}

function makeKeyForBook(book: Pick<BookTitle, 'title' | 'author' | 'ddc'>): string {
  const normTitle = book.title.trim().toLowerCase().replace(/\s+/g, ' ');
  const normAuthor = book.author.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${normTitle}||${normAuthor}||${book.ddc.trim()}`;
}

export function resetLibraryToInitialState(): LibraryState {
  const initial = buildInitialLibraryState();
  markAllCatalogueMigrationsCompleted();
  return initial;
}
