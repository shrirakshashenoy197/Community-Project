import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  LibraryState,
  MigrationProgress,
  MigrationVerificationReport,
} from '../types/library';
import { todayIsoDate } from './accessionRegisterService';
import {
  buildFirestoreAccessionDoc,
  buildFirestoreBookDoc,
  CloudActor,
} from './firestoreLibraryService';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function clampStr(val: string | undefined | null, maxLen: number): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

function sanitizeId(raw: string, fallbackPrefix: string, index: number): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 120);
  return cleaned || `${fallbackPrefix}_${index}`;
}

/**
 * Creates and downloads a complete JSON backup of the browser's existing localStorage
 * LibraryState before migration begins. Never modifies or clears localStorage.
 */
export function downloadLocalLibraryBackupJson(state: LibraryState): string {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `st-dominics-library-local-backup-${timestamp}.json`;
  const payload = {
    exportedAt: new Date().toISOString(),
    institution: "St. Dominic's School, Bantwal, Karnataka",
    counts: {
      books: state.books.length,
      copies: state.copies.length,
      accessionRecords: (state.accessionRecords || []).length,
      retiredAccessionNumbers: (state.retiredAccessionNumbers || []).length,
      students: state.students.length,
      transactions: state.transactions.length,
      exchanges: state.exchanges.length,
      editHistory: (state.editHistory || []).length,
      accessionEditHistory: (state.accessionEditHistory || []).length,
    },
    state,
  };

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return fileName;
}

/**
 * Safely migrates existing localStorage data (catalogue books, Kannada & English fields,
 * physical copies, accession records, retired numbers, students, loans, exchanges, and
 * edit history) to shared Cloud Firestore in idempotent batches without overwriting
 * existing cloud documents or deleting localStorage.
 */
export async function migrateLocalLibraryToCloud(
  localState: LibraryState,
  actor: CloudActor,
  onProgress?: (progress: MigrationProgress) => void
): Promise<MigrationVerificationReport> {
  const BATCH_SIZE = 100;
  const accessionRecords = localState.accessionRecords || [];
  const retiredNumbers = localState.retiredAccessionNumbers || [];
  const catalogueHistory = localState.editHistory || [];
  const accessionHistory = localState.accessionEditHistory || [];

  const totalItems =
    localState.books.length +
    localState.copies.length +
    accessionRecords.length +
    retiredNumbers.length +
    localState.students.length +
    localState.transactions.length +
    localState.exchanges.length +
    catalogueHistory.length +
    accessionHistory.length;

  let completed = 0;
  const emit = (stage: string) => {
    onProgress?.({ stage, completed, total: Math.max(1, totalItems) });
  };

  try {
    // 1. Migrate Catalogue Books (preserves all English & Kannada fields)
    emit('Migrating verified school catalogue books...');
    for (let i = 0; i < localState.books.length; i += BATCH_SIZE) {
      const slice = localState.books.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      let ops = 0;
      for (const book of slice) {
        const ref = doc(db, 'books', String(book.id));
        const existing = await getDoc(ref);
        if (!existing.exists()) {
          batch.set(ref, buildFirestoreBookDoc(book, actor, 1, true));
          ops++;
        }
      }
      if (ops > 0) await batch.commit();
      completed += slice.length;
      emit('Migrating verified school catalogue books...');
    }

    // 2. Migrate Physical Copies
    emit('Migrating physical copies...');
    for (let i = 0; i < localState.copies.length; i += BATCH_SIZE) {
      const slice = localState.copies.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      let ops = 0;
      for (let idx = 0; idx < slice.length; idx++) {
        const copy = slice[idx];
        const copyId = sanitizeId(copy.id, 'COPY', i + idx);
        const ref = doc(db, 'copies', copyId);
        const existing = await getDoc(ref);
        if (!existing.exists()) {
          batch.set(
            ref,
            stripUndefined({
              id: copyId,
              bookId: copy.bookId,
              accessionNumber: (copy.accessionNumber || '').slice(0, 64),
              condition: copy.condition || 'Good',
              status: copy.status || 'Available',
              sourceNote: clampStr(copy.sourceNote, 240),
              visibility: 'library',
              version: 1,
              updatedByUid: actor.uid,
              updatedByName: actor.displayName.slice(0, 120),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          ops++;
        }
      }
      if (ops > 0) await batch.commit();
      completed += slice.length;
      emit('Migrating physical copies...');
    }

    // 3. Migrate Retired Accession Numbers first so retired sentinels are protected
    emit('Migrating retired accession numbers...');
    for (let i = 0; i < retiredNumbers.length; i += BATCH_SIZE) {
      const slice = retiredNumbers.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      let ops = 0;
      for (const num of slice) {
        if (!Number.isSafeInteger(num) || num < 1) continue;
        const ref = doc(db, 'accessionRetired', String(num));
        const existing = await getDoc(ref);
        if (!existing.exists()) {
          batch.set(ref, {
            accessionNumber: num,
            previousTitle: 'Migrated retired accession number',
            retiredByUid: actor.uid,
            retiredByName: actor.displayName.slice(0, 120),
            visibility: 'library',
            retiredAt: serverTimestamp(),
          });
          ops++;
        }
      }
      if (ops > 0) await batch.commit();
      completed += slice.length;
      emit('Migrating retired accession numbers...');
    }

    // 4. Migrate Accession Register Records (preserving exact original accession numbers)
    emit('Migrating Library Accession Register records...');
    for (let i = 0; i < accessionRecords.length; i += BATCH_SIZE) {
      const slice = accessionRecords.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      let ops = 0;
      for (const rec of slice) {
        const ref = doc(db, 'accessionRecords', String(rec.accessionNumber));
        const existing = await getDoc(ref);
        if (!existing.exists()) {
          batch.set(
            ref,
            buildFirestoreAccessionDoc(
              {
                accessionNumber: rec.accessionNumber,
                bookId: rec.bookId,
                copyId: sanitizeId(rec.copyId, `COPY-ACC-${rec.accessionNumber}`, rec.accessionNumber),
                bookTitle: rec.bookTitle,
                bookTitleKannada: rec.bookTitleKannada,
                authorName: rec.authorName,
                authorNameKannada: rec.authorNameKannada,
                ddc: rec.ddc,
                category: rec.category,
                publisher: rec.publisher,
                edition: rec.edition,
                publicationYear: rec.publicationYear,
                isbn: rec.isbn,
                language: rec.language,
                shelfLocation: rec.shelfLocation,
                dateOfAccession: rec.dateOfAccession || todayIsoDate(),
                condition: rec.condition || 'Good',
                status: rec.status || 'Available',
                notes: rec.notes,
              },
              actor,
              1,
              true
            )
          );
          ops++;
        }
      }
      if (ops > 0) await batch.commit();
      completed += slice.length;
      emit('Migrating Library Accession Register records...');
    }

    // 5. Migrate Students
    emit('Migrating student members...');
    for (let i = 0; i < localState.students.length; i += BATCH_SIZE) {
      const slice = localState.students.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      let ops = 0;
      for (let idx = 0; idx < slice.length; idx++) {
        const student = slice[idx];
        const sid = sanitizeId(student.id, 'STU', i + idx);
        const ref = doc(db, 'students', sid);
        const existing = await getDoc(ref);
        if (!existing.exists()) {
          batch.set(
            ref,
            stripUndefined({
              id: sid,
              name: student.name.trim().slice(0, 160),
              grade: student.grade.trim().slice(0, 60),
              contact: clampStr(student.contact, 120),
              registeredAt: (student.registeredAt || todayIsoDate()).slice(0, 32),
              visibility: 'staff',
              createdByUid: actor.uid,
              updatedByUid: actor.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          ops++;
        }
      }
      if (ops > 0) await batch.commit();
      completed += slice.length;
      emit('Migrating student members...');
    }

    // 6. Migrate Transactions (Issue & Return history)
    emit('Migrating issue & return history...');
    for (let i = 0; i < localState.transactions.length; i += BATCH_SIZE) {
      const slice = localState.transactions.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      let ops = 0;
      for (let idx = 0; idx < slice.length; idx++) {
        const tx = slice[idx];
        const txId = sanitizeId(tx.id, 'TXN', i + idx);
        const ref = doc(db, 'transactions', txId);
        const existing = await getDoc(ref);
        if (!existing.exists()) {
          batch.set(
            ref,
            stripUndefined({
              id: txId,
              bookId: tx.bookId,
              copyId: sanitizeId(tx.copyId, 'COPY', i + idx),
              studentId: sanitizeId(tx.studentId, 'STU', i + idx),
              issueDate: (tx.issueDate || todayIsoDate()).slice(0, 32),
              dueDate: (tx.dueDate || todayIsoDate()).slice(0, 32),
              returnDate: clampStr(tx.returnDate, 32),
              status: tx.status === 'Returned' ? 'Returned' : 'Issued',
              notes: clampStr(tx.notes, 500),
              visibility: 'staff',
              createdByUid: actor.uid,
              updatedByUid: actor.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          ops++;
        }
      }
      if (ops > 0) await batch.commit();
      completed += slice.length;
      emit('Migrating issue & return history...');
    }

    // 7. Migrate Exchanges
    emit('Migrating book exchanges & donations...');
    for (let i = 0; i < localState.exchanges.length; i += BATCH_SIZE) {
      const slice = localState.exchanges.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      let ops = 0;
      for (let idx = 0; idx < slice.length; idx++) {
        const ex = slice[idx];
        const exId = sanitizeId(ex.id, 'EXC', i + idx);
        const ref = doc(db, 'exchanges', exId);
        const existing = await getDoc(ref);
        if (!existing.exists()) {
          batch.set(
            ref,
            stripUndefined({
              id: exId,
              type: ex.type,
              bookTitle: ex.bookTitle.trim().slice(0, 240),
              author: clampStr(ex.author, 200),
              category: ex.category,
              offeredInReturn: clampStr(ex.offeredInReturn, 240),
              contributorName: ex.contributorName.trim().slice(0, 120),
              contributorGrade: ex.contributorGrade.trim().slice(0, 60),
              condition: ex.condition,
              status: ex.status,
              submittedAt: (ex.submittedAt || todayIsoDate()).slice(0, 32),
              reviewedAt: clampStr(ex.reviewedAt, 32),
              librarianNote: clampStr(ex.librarianNote, 500),
              submittedByUid: actor.uid,
              visibility: 'library',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          ops++;
        }
      }
      if (ops > 0) await batch.commit();
      completed += slice.length;
      emit('Migrating book exchanges & donations...');
    }

    // 8. Migrate Edit History (Catalogue + Accession)
    emit('Migrating audit edit history...');
    const combinedHistory = [
      ...catalogueHistory.map((h, idx) => ({
        id: sanitizeId(h.id, 'HIST_CAT', idx),
        scope: 'catalogue' as const,
        recordId: `BOOK-${h.bookId}`,
        bookId: h.bookId,
        bookTitle: h.bookTitle.slice(0, 300),
        fieldChanged: h.fieldChanged.slice(0, 120),
        previousValue: (h.previousValue || 'Not available').slice(0, 500),
        newValue: (h.newValue || 'Not available').slice(0, 500),
        changeSource: h.changeSource.slice(0, 60),
        modifiedByName: actor.displayName.slice(0, 120),
      })),
      ...accessionHistory.map((h, idx) => ({
        id: sanitizeId(h.id, 'HIST_ACC', idx),
        scope: 'accession' as const,
        recordId: h.recordId.slice(0, 128),
        accessionNumber: h.accessionNumber,
        bookTitle: h.bookTitle.slice(0, 300),
        fieldChanged: h.fieldChanged.slice(0, 120),
        previousValue: (h.previousValue || 'Not recorded').slice(0, 500),
        newValue: (h.newValue || 'Not recorded').slice(0, 500),
        changeSource: 'Migrated Edit',
        modifiedByName: (h.modifiedBy || actor.displayName).slice(0, 120),
      })),
    ];

    for (let i = 0; i < combinedHistory.length; i += BATCH_SIZE) {
      const slice = combinedHistory.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      let ops = 0;
      for (const h of slice) {
        const ref = doc(db, 'editHistory', h.id);
        const existing = await getDoc(ref);
        if (!existing.exists()) {
          batch.set(
            ref,
            stripUndefined({
              ...h,
              modifiedByUid: actor.uid,
              visibility: 'staff',
              createdAt: serverTimestamp(),
            })
          );
          ops++;
        }
      }
      if (ops > 0) await batch.commit();
      completed += slice.length;
      emit('Migrating audit edit history...');
    }

    // 9. Synchronize Atomic Counters + Run Real Verification Against Firestore
    emit('Verifying migrated counts and sample Kannada/English records...');
    const report = await verifyCloudMigration(localState);

    const maxBookId = localState.books.reduce((m, b) => Math.max(m, b.id), 0);
    const maxAcc = Math.max(
      localState.accessionSequenceLast || 0,
      ...accessionRecords.map((r) => r.accessionNumber),
      ...retiredNumbers
    );

    const countersRef = doc(db, 'libraryMeta', 'counters');
    const existingCountersSnap = await getDoc(countersRef);
    const prevCounters = existingCountersSnap.exists() ? existingCountersSnap.data() : {};

    const counterBatch = writeBatch(db);
    counterBatch.set(
      countersRef,
      stripUndefined({
        visibility: 'library',
        accessionSequenceLast: Math.max(Number(prevCounters.accessionSequenceLast || 0), maxAcc),
        nextBookId: Math.max(Number(prevCounters.nextBookId || 1), maxBookId + 1),
        totalBooks: report.cloudCounts.books,
        totalAccessions: report.cloudCounts.accessionRecords,
        totalAvailableAccessions: accessionRecords.filter((r) => r.status === 'Available').length,
        totalIssuedAccessions: accessionRecords.filter((r) => r.status === 'Issued').length,
        retiredCount: report.cloudCounts.retiredNumbers,
        migrationCompletedAt: new Date().toISOString(),
        migrationVersion: 'v2-firestore-multiuser',
        updatedByUid: actor.uid,
        updatedByName: actor.displayName.slice(0, 120),
        updatedAt: serverTimestamp(),
      })
    );
    await counterBatch.commit();

    return report;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'migration');
  }
}

export async function verifyCloudMigration(
  localState: LibraryState
): Promise<MigrationVerificationReport> {
  const [
    booksCount,
    copiesCount,
    accCount,
    retiredCount,
    studCount,
    txCount,
    excCount,
    englishSampleSnap,
    kannadaSampleSnap,
  ] = await Promise.all([
    getCountFromServer(query(collection(db, 'books'), where('visibility', '==', 'library'))),
    getCountFromServer(query(collection(db, 'copies'), where('visibility', '==', 'library'))),
    getCountFromServer(
      query(collection(db, 'accessionRecords'), where('visibility', '==', 'library'))
    ),
    getCountFromServer(
      query(collection(db, 'accessionRetired'), where('visibility', '==', 'library'))
    ),
    getCountFromServer(query(collection(db, 'students'), where('visibility', '==', 'staff'))),
    getCountFromServer(query(collection(db, 'transactions'), where('visibility', '==', 'staff'))),
    getCountFromServer(query(collection(db, 'exchanges'), where('visibility', '==', 'library'))),
    getDocs(
      query(
        collection(db, 'books'),
        where('visibility', '==', 'library'),
        where('language', '==', 'English'),
        limit(1)
      )
    ),
    getDocs(
      query(
        collection(db, 'books'),
        where('visibility', '==', 'library'),
        where('language', '==', 'Kannada'),
        limit(1)
      )
    ),
  ]);

  const localCounts = {
    books: localState.books.length,
    copies: localState.copies.length,
    accessionRecords: (localState.accessionRecords || []).length,
    retiredNumbers: (localState.retiredAccessionNumbers || []).length,
    students: localState.students.length,
    transactions: localState.transactions.length,
    exchanges: localState.exchanges.length,
  };

  const cloudCounts = {
    books: booksCount.data().count,
    copies: copiesCount.data().count,
    accessionRecords: accCount.data().count,
    retiredNumbers: retiredCount.data().count,
    students: studCount.data().count,
    transactions: txCount.data().count,
    exchanges: excCount.data().count,
  };

  const allCountsMatched =
    cloudCounts.books >= localCounts.books &&
    cloudCounts.copies >= localCounts.copies &&
    cloudCounts.accessionRecords >= localCounts.accessionRecords &&
    cloudCounts.retiredNumbers >= localCounts.retiredNumbers &&
    cloudCounts.students >= localCounts.students &&
    cloudCounts.transactions >= localCounts.transactions &&
    cloudCounts.exchanges >= localCounts.exchanges;

  return {
    verifiedAt: new Date().toISOString(),
    localCounts,
    cloudCounts,
    sampleEnglishTitle: englishSampleSnap.docs[0]?.data()?.title
      ? String(englishSampleSnap.docs[0].data().title)
      : undefined,
    sampleKannadaTitle: kannadaSampleSnap.docs[0]?.data()?.title
      ? String(kannadaSampleSnap.docs[0].data().title)
      : undefined,
    allCountsMatched,
  };
}
