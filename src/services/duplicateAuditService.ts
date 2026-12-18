import {
  BookEditHistoryEntry,
  BookTitle,
  DuplicateAuditLogEntry,
  DuplicateMatchType,
  DuplicateReviewPair,
  LibraryBackupSnapshot,
  LibraryBackupSummary,
  LibraryState,
  PhysicalCopy,
  VerificationStatus,
} from '../types/library';
import { loadBackupSnapshots, saveBackupSnapshots } from '../utils/storage';

export const DUPLICATE_AUDIT_MIGRATION_FLAG_KEY = 'st_dominics_duplicate_audit_flag';
export const DUPLICATE_AUDIT_MIGRATION_VERSION = 'phase9_v4_2026_12_01';

// In-memory backup mirror so backup/restore also works cleanly in non-browser/test environments
let inMemoryBackupStore: LibraryBackupSnapshot[] = [];

export function hasCompletedDuplicateAuditMigration(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return (
      window.localStorage.getItem(DUPLICATE_AUDIT_MIGRATION_FLAG_KEY) ===
      DUPLICATE_AUDIT_MIGRATION_VERSION
    );
  } catch {
    return false;
  }
}

export function markDuplicateAuditMigrationCompleted(): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      DUPLICATE_AUDIT_MIGRATION_FLAG_KEY,
      DUPLICATE_AUDIT_MIGRATION_VERSION
    );
  } catch {
    // Ignore storage errors gracefully
  }
}

export function isDuplicatePairPendingVerification(pair: DuplicateReviewPair): boolean {
  return pair.status === 'Pending' || pair.status === 'Awaiting Physical Verification';
}

function pairKey(idA: number, idB: number): string {
  return idA < idB ? `DUP-${idA}-${idB}` : `DUP-${idB}-${idA}`;
}

function normalizeBaseTitle(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/\s*-\s*second copy$/i, '')
    .replace(/\s+/g, ' ');
}

function stripSeriesPrefix(title: string): string {
  return normalizeBaseTitle(title)
    .replace(/^101 questions & answers\s*-\s*/i, '')
    .replace(/^the\s+/i, '')
    .trim();
}

function resolveRestoredVerificationStatus(book: BookTitle): VerificationStatus {
  const hasIncTitle =
    Boolean(book.hasIncompleteTitle) ||
    book.title.includes('...') ||
    /unreadable title/i.test(book.title);
  if (hasIncTitle || book.requiresPhysicalInspection) {
    return 'Needs physical book check';
  }
  if (
    book.authorVerificationStatus === 'Verified' &&
    book.ddcVerificationStatus === 'Verified'
  ) {
    return 'Verified';
  }
  if (
    book.authorVerificationStatus === 'Probable' ||
    book.authorVerificationStatus === 'Verified'
  ) {
    return 'Probable';
  }
  return 'Needs physical book check';
}

export function getStoredBackupSnapshots(): LibraryBackupSnapshot[] {
  const disk = loadBackupSnapshots();
  if (disk.length > 0) {
    inMemoryBackupStore = disk;
    return disk;
  }
  return inMemoryBackupStore;
}

export function createRecoverableBackup(
  state: LibraryState,
  reason: string
): {
  summary: LibraryBackupSummary;
  updatedSummaries: LibraryBackupSummary[];
} {
  const createdAt = new Date().toISOString();
  const id = `BKP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const summary: LibraryBackupSummary = {
    id,
    createdAt,
    reason,
    bookCount: state.books.length,
    copyCount: state.copies.length,
    transactionCount: state.transactions.length,
  };

  // Deep clone core state cleanly without recursive backup bloat
  const snapshotState: LibraryState = JSON.parse(
    JSON.stringify({
      ...state,
      backupSummaries: undefined,
    })
  );

  const snapshot: LibraryBackupSnapshot = {
    summary,
    state: snapshotState,
  };

  const existing = getStoredBackupSnapshots();
  const nextSnapshots = [snapshot, ...existing].slice(0, 5);
  inMemoryBackupStore = nextSnapshots;
  saveBackupSnapshots(nextSnapshots);

  const updatedSummaries = nextSnapshots.map((s) => s.summary);
  return { summary, updatedSummaries };
}

export function restoreStateFromBackup(backupId: string): LibraryState | null {
  const all = getStoredBackupSnapshots();
  const found = all.find((s) => s.summary.id === backupId);
  if (!found) return null;

  const cloned: LibraryState = JSON.parse(JSON.stringify(found.state));
  return {
    ...cloned,
    backupSummaries: all.map((s) => s.summary),
    activities: [
      {
        id: `ACT-RESTORE-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'DUPLICATE_AUDIT' as const,
        description: `Restored recoverable library backup ${found.summary.id} (${found.summary.bookCount} records, "${found.summary.reason}").`,
      },
      ...(cloned.activities || []),
    ].slice(0, 50),
  };
}

export interface DetectedDuplicateResult {
  confirmedSecondCopyPairs: DuplicateReviewPair[];
  uncertainReviewPairs: DuplicateReviewPair[];
  excludedDifferentWorksNotes: string[];
}

export function detectDuplicateCandidates(
  books: BookTitle[],
  existingPairs: DuplicateReviewPair[] = []
): DetectedDuplicateResult {
  const resolvedPairMap = new Map<string, DuplicateReviewPair>();
  for (const p of existingPairs) {
    if (!isDuplicatePairPendingVerification(p)) {
      resolvedPairMap.set(pairKey(p.primaryBookId, p.candidateBookId), p);
    }
  }

  const confirmedSecondCopyPairs: DuplicateReviewPair[] = [];
  const uncertainReviewPairs: DuplicateReviewPair[] = [];
  const seenKeys = new Set<string>();
  const excludedSet = new Set<string>();

  for (let i = 0; i < books.length; i++) {
    for (let j = i + 1; j < books.length; j++) {
      const a = books[i];
      const b = books[j];

      // Preserve distinct volumes of the same encyclopedia / multi-volume set
      if (a.setName && b.setName && a.setName === b.setName) {
        if (a.isbn && a.isbn === b.isbn) {
          excludedSet.add(
            `${a.setName} (${a.volumeNumber || `#${a.id}`} vs ${b.volumeNumber || `#${b.id}`})`
          );
        }
        continue;
      }

      // Preserve distinct books that merely share placeholder "Unreadable title" with different authors
      if (/unreadable title/i.test(a.title) && /unreadable title/i.test(b.title)) {
        if (a.author && b.author && a.author !== b.author) {
          excludedSet.add(
            `Placeholder "Unreadable title" (#${a.id} ${a.author} vs #${b.id} ${b.author})`
          );
          continue;
        }
      }

      const key = pairKey(a.id, b.id);
      if (seenKeys.has(key)) continue;

      const resolved = resolvedPairMap.get(key);
      if (resolved) {
        // Respect prior librarian decision (Merged or Kept Separate)
        continue;
      }

      const normA = a.title.trim().toLowerCase().replace(/\s+/g, ' ');
      const normB = b.title.trim().toLowerCase().replace(/\s+/g, ' ');
      const baseA = normalizeBaseTitle(a.title);
      const baseB = normalizeBaseTitle(b.title);
      const isSecondCopyEntry =
        /\bsecond copy\b/i.test(a.title) || /\bsecond copy\b/i.test(b.title);

      const cleanIsbnA = (a.isbn || '').replace(/[^0-9Xx]/g, '');
      const cleanIsbnB = (b.isbn || '').replace(/[^0-9Xx]/g, '');
      const sameIsbn = Boolean(cleanIsbnA && cleanIsbnB && cleanIsbnA === cleanIsbnB);

      let matchType: DuplicateMatchType | null = null;
      let reason = '';
      let isConfirmedSecondCopy = false;

      if (baseA === baseB && isSecondCopyEntry) {
        matchType = 'Confirmed Second Copy';
        isConfirmedSecondCopy = true;
        reason = `Register explicitly records "${
          /\bsecond copy\b/i.test(b.title) ? b.title : a.title
        }" as a second physical copy of "${
          /\bsecond copy\b/i.test(b.title) ? a.title : b.title
        }" with matching DDC (${a.ddc}).`;
      } else if (normA === normB && sameIsbn) {
        matchType = 'Exact Title & ISBN';
        reason = `Exact same title, author (${a.author}), DDC (${a.ddc}), and ISBN (${a.isbn}), recorded with different sequential numbers (${
          a.bookNumber ? `Book No. ${a.bookNumber}` : `#${a.id}`
        } vs ${
          b.bookNumber ? `Book No. ${b.bookNumber}` : `#${b.id}`
        }). Inspect physical shelf to confirm whether these are two physical copies, distinct printings, or an accidental double entry.`;
      } else if (normA === normB) {
        matchType = 'Same Title Across Sections';
        reason = `Exact same title ("${a.title}"), author (${a.author || 'unconfirmed'}), and DDC (${
          a.ddc || 'blank'
        }) appear separately across shelf entries (${a.sourceSection || 'Shelf A'} vs ${
          b.sourceSection || 'Shelf B'
        }) without ISBN confirmation. Verify whether one is an abridged/distinct school edition or an extra copy.`;
      } else if (sameIsbn) {
        matchType = 'Shared ISBN / Title Variant';
        reason = `Both records match the same ISBN (${a.isbn}) and author (${a.author}) in "${
          a.sourceSection || 'Science Books'
        }" with variant titles ("${a.title}" vs "${b.title}"). Verify physical covers to confirm whether this is a shortened-vs-full duplicate entry or two distinct TERI/series books.`;
      } else if (
        stripSeriesPrefix(a.title).length >= 8 &&
        stripSeriesPrefix(a.title) === stripSeriesPrefix(b.title) &&
        a.ddc &&
        a.ddc === b.ddc &&
        a.sourceSection === b.sourceSection
      ) {
        matchType = 'Similar Core Title & Author';
        reason = `Both records sit in "${a.sourceSection || 'same shelf'}" under DDC ${
          a.ddc
        } and share the exact core title "${stripSeriesPrefix(a.title)}" ("${a.title}" vs "${
          b.title
        }"). Inspect physical book covers before merging or separating.`;
      }

      if (matchType) {
        seenKeys.add(key);
        const primary = a.id < b.id ? a : b;
        const candidate = a.id < b.id ? b : a;
        // Prefer master record without "Second copy" suffix if primary happens to have it
        const orderedPrimary = /\bsecond copy\b/i.test(primary.title) ? candidate : primary;
        const orderedCandidate = orderedPrimary.id === primary.id ? candidate : primary;

        const pair: DuplicateReviewPair = {
          id: key,
          primaryBookId: orderedPrimary.id,
          candidateBookId: orderedCandidate.id,
          matchType,
          reason,
          status: 'Awaiting Physical Verification',
        };
        if (isConfirmedSecondCopy) {
          confirmedSecondCopyPairs.push(pair);
        } else {
          uncertainReviewPairs.push(pair);
        }
      }
    }
  }

  return {
    confirmedSecondCopyPairs,
    uncertainReviewPairs,
    excludedDifferentWorksNotes: Array.from(excludedSet),
  };
}

export function mergeDuplicateBooksInState(
  state: LibraryState,
  params: {
    masterBookId: number;
    duplicateBookId: number;
    mergeMode: 'consolidate-physical-copy' | 'remove-redundant';
    reason: string;
    pairId?: string;
    skipBackup?: boolean;
  }
): {
  nextState: LibraryState;
  backupSummary: LibraryBackupSummary | null;
  error?: string;
} {
  const { masterBookId, duplicateBookId, mergeMode, reason, pairId, skipBackup } = params;
  if (masterBookId === duplicateBookId) {
    return {
      nextState: state,
      backupSummary: null,
      error: 'Master record and duplicate record must be different books.',
    };
  }

  const masterBook = state.books.find((b) => b.id === masterBookId);
  const duplicateBook = state.books.find((b) => b.id === duplicateBookId);
  if (!masterBook || !duplicateBook) {
    return {
      nextState: state,
      backupSummary: null,
      error: 'One or both selected book records could not be found.',
    };
  }

  // Always create a recoverable backup prior to modifying/removing records
  let backupSummary: LibraryBackupSummary | null = null;
  let nextBackupSummaries = state.backupSummaries || [];
  if (!skipBackup) {
    const bkp = createRecoverableBackup(
      state,
      `Pre-merge backup before consolidating #${duplicateBookId} ("${duplicateBook.title}") into #${masterBookId}`
    );
    backupSummary = bkp.summary;
    nextBackupSummaries = bkp.updatedSummaries;
  }

  const masterCopies = state.copies.filter((c) => c.bookId === masterBookId);
  const duplicateCopies = state.copies.filter((c) => c.bookId === duplicateBookId);
  const otherCopies = state.copies.filter(
    (c) => c.bookId !== masterBookId && c.bookId !== duplicateBookId
  );

  let mergedCopiesForMaster: PhysicalCopy[] = [];

  if (mergeMode === 'consolidate-physical-copy') {
    const baseMasterCopies: PhysicalCopy[] =
      masterCopies.length > 0
        ? masterCopies
        : [
            {
              id: `SRC-COPY-${masterBookId}-1`,
              bookId: masterBookId,
              accessionNumber: '',
              condition: 'Unverified',
              status: 'Unverified',
              sourceNote: masterBook.bookNumber
                ? `Physical copy #1 (Register Book No. ${masterBook.bookNumber})`
                : `Physical copy #1 (Catalogue ID #${masterBookId})`,
              isDemo: masterBook.isDemo,
            },
          ];

    const transferredDupCopies: PhysicalCopy[] =
      duplicateCopies.length > 0
        ? duplicateCopies.map((c) => ({
            ...c,
            bookId: masterBookId,
            sourceNote: c.sourceNote
              ? `${c.sourceNote} · Transferred from Book #${duplicateBookId}`
              : `Transferred from removed Book #${duplicateBookId}${
                  duplicateBook.bookNumber ? ` (Register No. ${duplicateBook.bookNumber})` : ''
                }`,
          }))
        : [
            {
              id: `SRC-COPY-${masterBookId}-${baseMasterCopies.length + 1}`,
              bookId: masterBookId,
              accessionNumber: '',
              condition: 'Unverified',
              status: 'Unverified',
              sourceNote: duplicateBook.bookNumber
                ? `Physical copy preserved from #${duplicateBookId} (Register Book No. ${duplicateBook.bookNumber}: "${duplicateBook.title}")`
                : `Physical copy preserved from #${duplicateBookId} ("${duplicateBook.title}")`,
              isDemo: duplicateBook.isDemo,
            },
          ];

    mergedCopiesForMaster = [...baseMasterCopies, ...transferredDupCopies];
  } else {
    // Accidental duplicate removal: still transfer any legitimate recorded/verified physical copies
    const transferredExplicit = duplicateCopies.map((c) => ({
      ...c,
      bookId: masterBookId,
      sourceNote: c.sourceNote
        ? `${c.sourceNote} · Preserved from #${duplicateBookId}`
        : `Preserved from merged #${duplicateBookId}`,
    }));
    mergedCopiesForMaster = [...masterCopies, ...transferredExplicit];
  }

  // Update all circulation transactions pointing to the removed record
  let updatedTransactionsCount = 0;
  const nextTransactions = state.transactions.map((tx) => {
    if (tx.bookId === duplicateBookId) {
      updatedTransactionsCount++;
      return { ...tx, bookId: masterBookId };
    }
    return tx;
  });

  // Update review pairs: resolve this pair and discard any stale pairs referencing the removed ID
  const nowIso = new Date().toISOString();
  const nextReviewPairs: DuplicateReviewPair[] = (state.duplicateReviewPairs || []).map((p) => {
    const matchesDirect =
      p.id === pairId ||
      ((p.primaryBookId === masterBookId && p.candidateBookId === duplicateBookId) ||
        (p.primaryBookId === duplicateBookId && p.candidateBookId === masterBookId));
    if (matchesDirect) {
      return {
        ...p,
        primaryBookId: masterBookId,
        candidateBookId: duplicateBookId,
        status: 'Merged',
        resolutionNote:
          mergeMode === 'consolidate-physical-copy'
            ? `Consolidated #${duplicateBookId} as physical copy under #${masterBookId}`
            : `Removed redundant duplicate #${duplicateBookId}; retained master #${masterBookId}`,
        resolvedAt: nowIso,
      };
    }
    // Re-point any other pending review pair mentioning duplicateBookId so it doesn't dangle
    if (p.primaryBookId === duplicateBookId || p.candidateBookId === duplicateBookId) {
      const otherId = p.primaryBookId === duplicateBookId ? p.candidateBookId : p.primaryBookId;
      if (otherId === masterBookId) {
        return { ...p, status: 'Merged', resolvedAt: nowIso };
      }
      return {
        ...p,
        primaryBookId: Math.min(masterBookId, otherId),
        candidateBookId: Math.max(masterBookId, otherId),
      };
    }
    return p;
  });

  const stillPendingForMaster = nextReviewPairs.some(
    (p) =>
      isDuplicatePairPendingVerification(p) &&
      (p.primaryBookId === masterBookId || p.candidateBookId === masterBookId)
  );

  // Merge non-conflicting bibliographic enrichments onto Master Record
  const nextSourceCount =
    mergeMode === 'consolidate-physical-copy'
      ? (masterBook.sourceEntriesCount || 1) + (duplicateBook.sourceEntriesCount || 1)
      : masterBook.sourceEntriesCount || 1;

  const updatedMasterBook: BookTitle = {
    ...masterBook,
    author:
      masterBook.author && masterBook.author !== 'Author to be confirmed'
        ? masterBook.author
        : duplicateBook.author || masterBook.author,
    coAuthors: masterBook.coAuthors || duplicateBook.coAuthors,
    editor: masterBook.editor || duplicateBook.editor,
    illustrator: masterBook.illustrator || duplicateBook.illustrator,
    translator: masterBook.translator || duplicateBook.translator,
    isbn: masterBook.isbn || duplicateBook.isbn,
    publisher: masterBook.publisher || duplicateBook.publisher,
    series: masterBook.series || duplicateBook.series,
    edition: masterBook.edition || duplicateBook.edition,
    publicationYear: masterBook.publicationYear || duplicateBook.publicationYear,
    researchCitations:
      masterBook.researchCitations && masterBook.researchCitations.length > 0
        ? masterBook.researchCitations
        : duplicateBook.researchCitations,
    sourceEntriesCount: nextSourceCount,
    needsDuplicateReview: stillPendingForMaster,
    verificationStatus: stillPendingForMaster
      ? 'Potential Duplicate – Manual Review'
      : masterBook.verificationStatus === 'Potential Duplicate – Manual Review'
      ? resolveRestoredVerificationStatus(masterBook)
      : masterBook.verificationStatus,
    copyVerificationNote:
      mergeMode === 'consolidate-physical-copy'
        ? `Preserves ${mergedCopiesForMaster.length} physical copies (${
            masterBook.bookNumber ? `Register No. ${masterBook.bookNumber}` : `ID #${masterBookId}`
          }${
            duplicateBook.bookNumber
              ? ` & Register No. ${duplicateBook.bookNumber}`
              : ` & former ID #${duplicateBookId}`
          }) — shelf availability check pending`
        : masterBook.copyVerificationNote,
  };

  const nextBooks = state.books
    .filter((b) => b.id !== duplicateBookId)
    .map((b) => (b.id === masterBookId ? updatedMasterBook : b));

  const auditEntry: DuplicateAuditLogEntry = {
    id: `DUP-AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    action:
      mergeMode === 'consolidate-physical-copy'
        ? 'Consolidated Physical Copy'
        : 'Removed Redundant Duplicate',
    masterBookId,
    masterBookNumber: masterBook.bookNumber,
    masterBookTitle: masterBook.title,
    removedBookId: duplicateBookId,
    removedBookNumber: duplicateBook.bookNumber,
    removedBookTitle: duplicateBook.title,
    removedBookDdc: duplicateBook.ddc,
    removedBookAuthor: duplicateBook.author,
    preservedPhysicalCopies: mergedCopiesForMaster.length,
    updatedTransactionsCount,
    backupId: backupSummary?.id,
    details: reason,
  };

  const editEntry: BookEditHistoryEntry = {
    id: `EDIT-DUP-${duplicateBookId}-${Date.now()}`,
    bookId: masterBookId,
    bookTitle: masterBook.title,
    fieldChanged:
      mergeMode === 'consolidate-physical-copy'
        ? 'Physical Copy Consolidation'
        : 'Duplicate Record Merge',
    previousValue: `Removed Entry #${duplicateBookId}${
      duplicateBook.bookNumber ? ` (No. ${duplicateBook.bookNumber})` : ''
    }: "${duplicateBook.title}"`,
    newValue: `Retained Master #${masterBookId}${
      masterBook.bookNumber ? ` (No. ${masterBook.bookNumber})` : ''
    } · ${mergedCopiesForMaster.length} ${
      mergedCopiesForMaster.length === 1 ? 'copy' : 'copies'
    } linked`,
    changedAt: nowIso,
    changeSource: 'Duplicate Merge',
  };

  const nextState: LibraryState = {
    ...state,
    books: nextBooks,
    copies: [...otherCopies, ...mergedCopiesForMaster],
    transactions: nextTransactions,
    duplicateReviewPairs: nextReviewPairs,
    duplicateAuditLogs: [auditEntry, ...(state.duplicateAuditLogs || [])],
    backupSummaries: nextBackupSummaries,
    editHistory: [editEntry, ...(state.editHistory || [])].slice(0, 250),
    activities: [
      {
        id: `ACT-DUP-MRG-${Date.now()}`,
        timestamp: nowIso,
        type: 'DUPLICATE_AUDIT' as const,
        description: `${
          mergeMode === 'consolidate-physical-copy'
            ? 'Consolidated 2nd physical copy'
            : 'Merged redundant duplicate'
        } #${duplicateBookId} ("${duplicateBook.title}") into Master #${masterBookId} ("${
          masterBook.title
        }").`,
      },
      ...(state.activities || []),
    ].slice(0, 50),
  };

  return { nextState, backupSummary };
}

export function rejectDuplicatePairInState(
  state: LibraryState,
  pairId: string,
  resolutionNote = 'Confirmed distinct edition / independent shelf record by librarian'
): LibraryState {
  const targetPair = (state.duplicateReviewPairs || []).find((p) => p.id === pairId);
  if (!targetPair) return state;

  const nowIso = new Date().toISOString();
  const nextPairs: DuplicateReviewPair[] = (state.duplicateReviewPairs || []).map((p) =>
    p.id === pairId
      ? {
          ...p,
          status: 'Kept Separate',
          resolutionNote,
          resolvedAt: nowIso,
        }
      : p
  );

  const hasOtherPendingPair = (bookId: number) =>
    nextPairs.some(
      (p) =>
        isDuplicatePairPendingVerification(p) &&
        (p.primaryBookId === bookId || p.candidateBookId === bookId)
    );

  const nextBooks = state.books.map((book) => {
    if (book.id !== targetPair.primaryBookId && book.id !== targetPair.candidateBookId) {
      return book;
    }
    const stillPending = hasOtherPendingPair(book.id);
    if (stillPending) return book;
    return {
      ...book,
      needsDuplicateReview: book.sourceEntriesCount > 1 && book.sourceSection?.includes('·'),
      verificationStatus:
        book.verificationStatus === 'Potential Duplicate – Manual Review'
          ? resolveRestoredVerificationStatus(book)
          : book.verificationStatus,
    };
  });

  const bookA = state.books.find((b) => b.id === targetPair.primaryBookId);
  const bookB = state.books.find((b) => b.id === targetPair.candidateBookId);

  const auditEntry: DuplicateAuditLogEntry = {
    id: `DUP-SEP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    action: 'Kept Separate',
    masterBookId: targetPair.primaryBookId,
    masterBookNumber: bookA?.bookNumber,
    masterBookTitle: bookA?.title || `Book #${targetPair.primaryBookId}`,
    removedBookId: targetPair.candidateBookId,
    removedBookNumber: bookB?.bookNumber,
    removedBookTitle: bookB?.title || `Book #${targetPair.candidateBookId}`,
    preservedPhysicalCopies: 0,
    updatedTransactionsCount: 0,
    details: resolutionNote,
  };

  return {
    ...state,
    books: nextBooks,
    duplicateReviewPairs: nextPairs,
    duplicateAuditLogs: [auditEntry, ...(state.duplicateAuditLogs || [])],
    activities: [
      {
        id: `ACT-DUP-SEP-${Date.now()}`,
        timestamp: nowIso,
        type: 'DUPLICATE_AUDIT' as const,
        description: `Kept #${targetPair.primaryBookId} and #${targetPair.candidateBookId} as separate catalogue records (${resolutionNote}).`,
      },
      ...(state.activities || []),
    ].slice(0, 50),
  };
}

/**
 * Runs complete Phase 9 duplicate audit cleanly and idempotently:
 * 1. Creates a recoverable backup BEFORE removing any confirmed duplicate entry.
 * 2. Safely consolidates unambiguous duplicate physical-copy rows (Book No. 88 -> Book No. 87)
 *    preserving BOTH physical copies & logging the removed entry ID in audit log.
 * 3. Flags uncertain matches as "Potential Duplicate – Manual Review" for side-by-side librarian review.
 */
export function runInitialDuplicateAuditOnState(state: LibraryState): LibraryState {
  if (state.books.length === 0) return state;

  // Step 1: Take recoverable pre-audit backup snapshot before any duplicate removal
  const { summary: initialBackup, updatedSummaries } = createRecoverableBackup(
    state,
    'Pre-Phase-9 Duplicate Audit Recoverable Backup'
  );

  let workingState: LibraryState = {
    ...state,
    backupSummaries: updatedSummaries,
    duplicateReviewPairs: state.duplicateReviewPairs || [],
    duplicateAuditLogs: [
      {
        id: `DUP-BKP-${Date.now()}`,
        timestamp: initialBackup.createdAt,
        action: 'Backup Created',
        masterBookId: 0,
        masterBookTitle: 'Full Catalogue Snapshot',
        preservedPhysicalCopies: state.copies.length,
        updatedTransactionsCount: 0,
        backupId: initialBackup.id,
        details: `Recoverable backup ${initialBackup.id} saved (${initialBackup.bookCount} records, ${initialBackup.copyCount} physical copy entries) prior to Phase 9 duplicate audit.`,
      },
      ...(state.duplicateAuditLogs || []),
    ],
  };

  // Step 2: Detect confirmed second-copy redundancies and uncertain potential duplicates
  const detection = detectDuplicateCandidates(
    workingState.books,
    workingState.duplicateReviewPairs
  );

  for (const confirmedPair of detection.confirmedSecondCopyPairs) {
    const merged = mergeDuplicateBooksInState(workingState, {
      masterBookId: confirmedPair.primaryBookId,
      duplicateBookId: confirmedPair.candidateBookId,
      mergeMode: 'consolidate-physical-copy',
      reason: confirmedPair.reason,
      skipBackup: true, // Already backed up cleanly right above
    });
    if (!merged.error) {
      workingState = merged.nextState;
      // Attach backup ID to the newest audit entry
      if (workingState.duplicateAuditLogs && workingState.duplicateAuditLogs.length > 0) {
        workingState.duplicateAuditLogs[0] = {
          ...workingState.duplicateAuditLogs[0],
          backupId: initialBackup.id,
        };
      }
    }
  }

  // Step 3: Refresh uncertain candidate pairs after confirmed consolidations
  const postMergeDetection = detectDuplicateCandidates(
    workingState.books,
    workingState.duplicateReviewPairs
  );

  const existingPairIds = new Set(
    (workingState.duplicateReviewPairs || []).map((p) => p.id)
  );
  const combinedPairs: DuplicateReviewPair[] = [
    ...(workingState.duplicateReviewPairs || []),
    ...postMergeDetection.uncertainReviewPairs.filter((p) => !existingPairIds.has(p.id)),
  ];

  const pendingBookIds = new Set<number>();
  for (const pair of combinedPairs) {
    if (isDuplicatePairPendingVerification(pair)) {
      pendingBookIds.add(pair.primaryBookId);
      pendingBookIds.add(pair.candidateBookId);
    }
  }

  const flaggedBooks = workingState.books.map((book) => {
    if (!pendingBookIds.has(book.id)) return book;
    const matchingPairs = combinedPairs.filter(
      (p) =>
        isDuplicatePairPendingVerification(p) &&
        (p.primaryBookId === book.id || p.candidateBookId === book.id)
    );
    return {
      ...book,
      needsDuplicateReview: true,
      verificationStatus: 'Potential Duplicate – Manual Review' as const,
      copyVerificationNote:
        matchingPairs[0]?.reason || book.copyVerificationNote,
    };
  });

  const nowIso = new Date().toISOString();
  return {
    ...workingState,
    books: flaggedBooks,
    duplicateReviewPairs: combinedPairs,
    duplicateAuditCompletedAt: nowIso,
    activities: [
      {
        id: `ACT-DUP-AUDIT-${Date.now()}`,
        timestamp: nowIso,
        type: 'DUPLICATE_AUDIT' as const,
        description: `Completed Phase 9 duplicate audit: ${detection.confirmedSecondCopyPairs.length} physical-copy redundancy consolidated with backup (${initialBackup.id}); ${postMergeDetection.uncertainReviewPairs.length} uncertain pairs marked Awaiting Physical Verification.`,
      },
      ...(workingState.activities || []),
    ].slice(0, 50),
  };
}

export function markPendingDuplicatePairsAwaitingVerification(
  state: LibraryState
): LibraryState {
  const existingPairs = state.duplicateReviewPairs || [];
  let changed = false;
  const nextPairs: DuplicateReviewPair[] = existingPairs.map((pair) => {
    if (pair.status === 'Pending') {
      changed = true;
      return {
        ...pair,
        status: 'Awaiting Physical Verification' as const,
      };
    }
    return pair;
  });
  if (!changed) return state;
  return {
    ...state,
    duplicateReviewPairs: nextPairs,
  };
}
