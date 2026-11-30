import { createEmptyLibraryState } from '../data/demoData';
import { LibraryState } from '../types/library';

const STORAGE_KEY = 'st_dominics_digital_library_v2_verified';
const LEGACY_STORAGE_KEY = 'st_dominics_digital_library_v1';
const ADMIN_SESSION_KEY = 'st_dominics_demo_admin_v1';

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
      students: Array.isArray(parsed.students) ? parsed.students : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      exchanges: Array.isArray(parsed.exchanges) ? parsed.exchanges : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      editHistory: Array.isArray(parsed.editHistory) ? parsed.editHistory : [],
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
