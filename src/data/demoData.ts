import { LibraryState } from '../types/library';

export function createEmptyLibraryState(): LibraryState {
  return {
    books: [],
    copies: [],
    students: [],
    transactions: [],
    exchanges: [],
    activities: [],
    editHistory: [],
  };
}
