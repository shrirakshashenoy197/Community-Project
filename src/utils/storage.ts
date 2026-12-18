import { createEmptyLibraryState } from '../data/demoData';
import { LibraryBackupSnapshot, LibraryState } from '../types/library';

const STORAGE_KEY = 'st_dominics_digital_library_v2_verified';
const LEGACY_STORAGE_KEY = 'st_dominics_digital_library_v1';
const ADMIN_SESSION_KEY = 'st_dominics_demo_admin_v1';
const BACKUPS_STORAGE_KEY = 'st_dominics_library_backups_v1';

export function loadLibraryState(): LibraryState {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      return createEmptyLibraryState();
    }
    const parsed = JSON.parse(raw) as Partial<LibraryState>;
    return {
      books: Array.isArray(parsed.books) ? parsed.books : [],
      copies: Array.isArray(parsed.copies) ? parsed.copies : [],
      accessionRecords: Array.isArray(parsed.accessionRecords) ? parsed.accessionRecords : [],
      accessionSequenceLast:
        typeof parsed.accessionSequenceLast === 'number' && parsed.accessionSequenceLast >= 0
          ? parsed.accessionSequenceLast
          : 0,
      retiredAccessionNumbers: Array.isArray(parsed.retiredAccessionNumbers)
        ? parsed.retiredAccessionNumbers.filter((n): n is number => typeof n === 'number' && n > 0)
        : [],
      accessionEditHistory: Array.isArray(parsed.accessionEditHistory)
        ? parsed.accessionEditHistory
        : [],
      students: Array.isArray(parsed.students) ? parsed.students : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      exchanges: Array.isArray(parsed.exchanges) ? parsed.exchanges : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      editHistory: Array.isArray(parsed.editHistory) ? parsed.editHistory : [],
      duplicateReviewPairs: Array.isArray(parsed.duplicateReviewPairs)
        ? parsed.duplicateReviewPairs
        : [],
      duplicateAuditLogs: Array.isArray(parsed.duplicateAuditLogs)
        ? parsed.duplicateAuditLogs
        : [],
      backupSummaries: Array.isArray(parsed.backupSummaries)
        ? parsed.backupSummaries
        : [],
      duplicateAuditCompletedAt: parsed.duplicateAuditCompletedAt,
      importAuditMeta: parsed.importAuditMeta,
      lastImportedFileName: parsed.lastImportedFileName,
      lastImportedAt: parsed.lastImportedAt,
    };
  } catch {
    return createEmptyLibraryState();
  }
}

export function saveLibraryState(state: LibraryState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadBackupSnapshots(): LibraryBackupSnapshot[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(BACKUPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBackupSnapshots(snapshots: LibraryBackupSnapshot[]): void {
  try {
    if (typeof window === 'undefined') return;
    const capped = snapshots.slice(0, 5);
    window.localStorage.setItem(BACKUPS_STORAGE_KEY, JSON.stringify(capped));
  } catch {
    // If browser storage quota is tight, retain at least the two most recent backups
    try {
      window.localStorage.setItem(BACKUPS_STORAGE_KEY, JSON.stringify(snapshots.slice(0, 2)));
    } catch {
      // Ignore quota exhaustion gracefully
    }
  }
}

export function loadDemoAdminFlag(): boolean {
  try {
    return window.localStorage.getItem(ADMIN_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveDemoAdminFlag(isAdmin: boolean): void {
  try {
    window.localStorage.setItem(ADMIN_SESSION_KEY, isAdmin ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}
