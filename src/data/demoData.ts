import { LibraryState } from '../types/library';

export function createEmptyLibraryState(): LibraryState {
  return {
    books: [],
    copies: [],
    accessionRecords: [],
    accessionSequenceLast: 0,
    retiredAccessionNumbers: [],
    accessionEditHistory: [],
    students: [],
    transactions: [],
    exchanges: [],
    activities: [],
    editHistory: [],
  };
}
