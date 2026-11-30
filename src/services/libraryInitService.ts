import {
  CATALOGUE_RESEARCH_MIGRATION_FLAG_KEY,
  CATALOGUE_RESEARCH_MIGRATION_VERSION,
  RESEARCH_DATE,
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

export function markAllCatalogueMigrationsCompleted(): void {
  markCatalogueMigrationCompleted();
  mark135CatalogueMigrationCompleted();
  markResearchMigrationCompleted();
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

export function applyBibliographicResearchPatch(
  book: BookTitle,
  historyCollector?: BookEditHistoryEntry[]
): BookTitle {
  const patch = getResearchPatchForBook(book);
  const currentAuthor = book.author.trim();
  const isUnverifiedRawAuthor =
    !currentAuthor ||
    currentAuthor === 'Author to be confirmed' ||
    currentAuthor.includes('(provisional)') ||
    KNOWN_SEEDED_AUTHOR_CORRECTIONS.has(currentAuthor);

  let nextAuthor = book.author;
  if (patch.author && patch.author !== currentAuthor && isUnverifiedRawAuthor) {
    nextAuthor = patch.author;
    if (historyCollector && currentAuthor && currentAuthor !== 'Author to be confirmed') {
      historyCollector.push(
        makeResearchHistoryEntry(book.id, book.title, 'Author Name', currentAuthor, patch.author)
      );
    }
  }

  let nextDdc = book.ddc;
  let nextPreviousDdc = book.previousDdc;
  if (
    patch.ddc &&
    patch.ddc !== book.ddc &&
    (!patch.previousDdc || book.ddc === patch.previousDdc)
  ) {
    nextPreviousDdc = book.ddc;
    nextDdc = patch.ddc;
    if (historyCollector) {
      historyCollector.push(
        makeResearchHistoryEntry(
          book.id,
          book.title,
          'DDC Classification Number',
          book.ddc,
          patch.ddc
        )
      );
    }
  } else if (patch.previousDdc && !nextPreviousDdc && book.ddc === patch.ddc) {
    nextPreviousDdc = patch.previousDdc;
  }

  const nextCoAuthors = book.coAuthors || patch.coAuthors;
  const nextEditor = book.editor || patch.editor;
  const nextIllustrator = book.illustrator || patch.illustrator;
  const nextTranslator = book.translator || patch.translator;
  const nextPublisher = book.publisher || patch.publisher;
  const nextSeries = book.series || patch.series;
  const nextIsbn = book.isbn || patch.isbn;
  const nextEdition = book.edition || patch.edition;
  const nextPublicationYear = book.publicationYear || patch.publicationYear;
  const nextRecommendedDdc = book.recommendedDdc || patch.recommendedDdc;

  const hasIncompleteTitle =
    patch.hasIncompleteTitle ??
    (book.title.includes('...') || /unreadable title/i.test(book.title));

  const requiresPhysicalInspection =
    patch.requiresPhysicalInspection ??
    (hasIncompleteTitle ||
      patch.verificationStatus === 'Needs physical book check' ||
      patch.authorVerificationStatus === 'Needs physical book check' ||
      patch.authorVerificationStatus === 'Unidentified');

  const needsDuplicateReview = Boolean(book.needsDuplicateReview || patch.needsDuplicateReview);

  let nextVerificationStatus = patch.verificationStatus;
  if (hasIncompleteTitle || requiresPhysicalInspection || needsDuplicateReview) {
    if (nextVerificationStatus === 'Verified') {
      nextVerificationStatus = 'Needs physical book check';
    }
  }

  return {
    ...book,
    author: nextAuthor,
    coAuthors: nextCoAuthors,
    editor: nextEditor,
    illustrator: nextIllustrator,
    translator: nextTranslator,
    ddc: nextDdc,
    previousDdc: nextPreviousDdc,
    recommendedDdc: nextRecommendedDdc,
    publisher: nextPublisher,
    series: nextSeries,
    isbn: nextIsbn,
    edition: nextEdition,
    publicationYear: nextPublicationYear,
    needsDuplicateReview,
    verificationStatus: nextVerificationStatus,
    authorVerificationStatus: patch.authorVerificationStatus,
    ddcVerificationStatus: patch.ddcVerificationStatus,
    hasIncompleteTitle,
    requiresPhysicalInspection,
    researchCitations:
      book.researchCitations && book.researchCitations.length > 0
        ? book.researchCitations
        : patch.researchCitations,
    researchDate: book.researchDate || RESEARCH_DATE,
    researchConfidence: book.researchConfidence || patch.researchConfidence,
    researchNotes: book.researchNotes || patch.researchNotes,
  };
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

  return {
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
    didMigrate = true;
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
