export const BOOK_CATEGORIES = [
  'Science',
  'History',
  'Social Science',
  'General Knowledge & Quiz',
  'Stories & Literature',
  'Kannada Books',
  'Reference Books',
  'Others',
] as const;

export type BookCategory = (typeof BOOK_CATEGORIES)[number];

export const BOOK_LANGUAGES = [
  'English',
  'Kannada',
  'Multilingual',
] as const;

export type BookLanguage = (typeof BOOK_LANGUAGES)[number];

export const VERIFICATION_STATUSES = [
  'Verified',
  'Probable',
  'Needs physical book check',
  'Potential Duplicate – Manual Review',
  'Unidentified',
  'Provisional',
  'Author to be confirmed',
  'Title to be confirmed',
  'DDC to be confirmed',
  'Partial record',
  'Needs verification',
] as const;

export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export type AuthorVerificationStatus =
  | 'Verified'
  | 'Probable'
  | 'Needs physical book check'
  | 'Unidentified';

export type DdcVerificationStatus =
  | 'Verified'
  | 'Correction Recommended'
  | 'Needs verification';

export interface ResearchCitation {
  sourceName: string;
  sourceUrl: string;
  confirmedInfo: string;
  researchDate: string;
  confidence: 'High' | 'Medium' | 'Low';
}

export type CopyStatus = 'Available' | 'Issued' | 'Missing / Repair' | 'Unverified';

export type CopyCondition = 'Good' | 'Fair' | 'Worn' | 'Unverified';

export const EXCHANGE_STATUSES = [
  'Pending',
  'Approved',
  'Rejected',
  'Completed',
] as const;

export type ExchangeStatus = (typeof EXCHANGE_STATUSES)[number];

export type ExchangeType = 'Exchange' | 'Donation';

export type NavPage =
  | 'dashboard'
  | 'catalogue'
  | 'accession-register'
  | 'book-details'
  | 'issue-return'
  | 'exchange'
  | 'students'
  | 'admin'
  | 'reports'
  | 'about';

export const ACCESSION_BOOK_STATUSES = [
  'Available',
  'Issued',
  'Under Maintenance',
  'Lost',
] as const;

export type AccessionBookStatus = (typeof ACCESSION_BOOK_STATUSES)[number];

export const ACCESSION_CONDITIONS = ['New', 'Good', 'Damaged'] as const;

export type AccessionCondition = (typeof ACCESSION_CONDITIONS)[number];

export interface AccessionRecord {
  id: string; // e.g., "ACC-1"
  accessionNumber: number; // Permanent unique positive sequential integer (1..5000+)
  bookId: number; // Linked BookTitle.id in the catalogue
  copyId: string; // Linked PhysicalCopy.id for live Issue & Return sync
  bookTitle: string;
  bookTitleKannada?: string;
  authorName: string; // Explicit "Unknown" allowed
  authorNameKannada?: string;
  ddc?: string;
  category?: BookCategory;
  publisher?: string;
  edition?: string;
  publicationYear?: string;
  isbn?: string;
  language?: BookLanguage;
  shelfLocation?: string;
  dateOfAccession: string; // YYYY-MM-DD
  condition: AccessionCondition;
  status: AccessionBookStatus;
  notes?: string;
  version?: number; // Monotonic optimistic concurrency version
  createdByUid?: string;
  createdByName?: string;
  updatedByUid?: string;
  updatedByName?: string;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export interface AccessionEditHistoryEntry {
  id: string;
  recordId: string;
  accessionNumber: number;
  bookTitle: string;
  fieldChanged: string;
  previousValue: string;
  newValue: string;
  changedAt: string; // ISO string
  modifiedBy: string;
}

export interface BookTitle {
  id: number;
  bookNumber?: number; // Supplied register/catalogue book number (e.g. 1–135)
  title: string;
  titleKannada?: string; // Optional Kannada Unicode title
  author: string; // Primary author, or "Author to be confirmed" / "Unidentified" / empty when unknown
  authorKannada?: string; // Optional Kannada Unicode author
  coAuthors?: string; // Co-authors where applicable
  editor?: string; // Editor where work is edited
  illustrator?: string; // Illustrator in separate field when documented
  translator?: string; // Translator where applicable
  ddc: string; // Current DDC classification string preserving decimals; empty string if blank
  previousDdc?: string; // Preserved prior DDC when a classification correction is recorded
  recommendedDdc?: string; // Recommended DDC classification from bibliographic/DDC review
  category: BookCategory;
  language: BookLanguage;
  publisher?: string; // Publisher name
  series?: string; // Book series name
  isbn?: string; // Verified ISBN-13 / ISBN-10 where confirmed
  edition?: string; // Edition note where available
  publicationYear?: string; // Publication year / copyright year where available
  setName?: string; // Parent encyclopedia or multi-volume set name
  volumeNumber?: string; // e.g., "Vol 4", "Volume 1"
  volumeSubtitle?: string; // e.g., "CAISSON to CLOISONNE"
  localShelfLabel?: string; // e.g., "030 RIC" when different from catalogue DDC
  knownOtherVolumes?: string; // e.g., "1, 2, 3, 6, 8, 13"
  sourceSection?: string; // Original shelf/section label
  sourceEntriesCount: number; // How many rows in source list map to this record
  copyCountVerified: boolean; // True only when physical copy status/count is verified
  copyVerificationNote?: string; // e.g., "Copy count needs verification" or cross-section flag
  needsDuplicateReview?: boolean; // True when repeated across sections with uncertain copy link
  verificationStatus: VerificationStatus;
  authorVerificationStatus?: AuthorVerificationStatus;
  ddcVerificationStatus?: DdcVerificationStatus;
  hasIncompleteTitle?: boolean;
  requiresPhysicalInspection?: boolean;
  originalRegisterTitle?: string; // Preserved verbatim shelf register text when an incomplete/OCR title is recovered
  physicalCheckMissing?: string; // Structured summary of missing details for the physical inspection queue
  physicalCheckAction?: string; // Exact verification step required at the library shelf
  physicalCheckRequiredPages?: string; // e.g., "Cover Page + Title Page + Copyright Page"
  researchCitations?: ResearchCitation[];
  researchDate?: string; // YYYY-MM-DD
  researchConfidence?: 'High' | 'Medium' | 'Low' | 'Unverified';
  researchNotes?: string;
  notes?: string;
  addedAt: string; // YYYY-MM-DD
  version?: number;
  createdByUid?: string;
  createdByName?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt?: string;
  isDemo?: boolean;
}

export interface PhysicalCopy {
  id: string;
  bookId: number;
  accessionNumber: string; // Empty string if unknown -> UI renders "Not available"
  condition: CopyCondition;
  status: CopyStatus;
  sourceNote?: string;
  isDemo?: boolean;
}

export interface StudentMember {
  id: string;
  name: string;
  grade: string;
  contact?: string;
  registeredAt: string; // YYYY-MM-DD
  isDemo?: boolean;
}

export interface IssueTransaction {
  id: string;
  bookId: number;
  copyId: string;
  studentId: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  returnDate?: string; // YYYY-MM-DD
  status: 'Issued' | 'Returned';
  notes?: string;
  isDemo?: boolean;
}

export interface ExchangeRequest {
  id: string;
  type: ExchangeType;
  bookTitle: string;
  author?: string;
  category: BookCategory;
  offeredInReturn?: string;
  contributorName: string;
  contributorGrade: string;
  condition: 'Like New' | 'Good' | 'Fair' | 'Worn';
  status: ExchangeStatus;
  submittedAt: string; // YYYY-MM-DD
  reviewedAt?: string;
  librarianNote?: string;
  isDemo?: boolean;
}

export interface ActivityLogItem {
  id: string;
  timestamp: string; // ISO string
  type:
    | 'ISSUE'
    | 'RETURN'
    | 'CATALOGUE_ADD'
    | 'CATALOGUE_EDIT'
    | 'CATALOGUE_IMPORT'
    | 'ACCESSION_ADD'
    | 'ACCESSION_EDIT'
    | 'ACCESSION_DELETE'
    | 'ACCESSION_IMPORT'
    | 'MEMBER_ADD'
    | 'EXCHANGE_UPDATE'
    | 'DUPLICATE_AUDIT';
  description: string;
}

export interface BookEditHistoryEntry {
  id: string;
  bookId: number;
  bookTitle: string;
  fieldChanged: string;
  previousValue: string;
  newValue: string;
  changedAt: string; // ISO string
  changeSource:
    | 'Single Edit'
    | 'Bulk Edit'
    | 'Undo'
    | 'Bibliographic Research'
    | 'Duplicate Audit'
    | 'Duplicate Merge';
}

export interface RecentEditUndoSnapshot {
  label: string;
  previousBooks: BookTitle[];
  previousCopies: PhysicalCopy[];
  createdAt: string;
}

export type DuplicateMatchType =
  | 'Exact Title & ISBN'
  | 'Same Title Across Sections'
  | 'Shared ISBN / Title Variant'
  | 'Similar Core Title & Author'
  | 'Confirmed Second Copy';

export interface DuplicateReviewPair {
  id: string;
  primaryBookId: number;
  candidateBookId: number;
  matchType: DuplicateMatchType;
  reason: string;
  status: 'Pending' | 'Awaiting Physical Verification' | 'Merged' | 'Kept Separate';
  resolutionNote?: string;
  resolvedAt?: string;
}

export interface DuplicateAuditLogEntry {
  id: string;
  timestamp: string; // ISO string
  action:
    | 'Backup Created'
    | 'Consolidated Physical Copy'
    | 'Removed Redundant Duplicate'
    | 'Kept Separate';
  masterBookId: number;
  masterBookNumber?: number;
  masterBookTitle: string;
  removedBookId?: number;
  removedBookNumber?: number;
  removedBookTitle?: string;
  removedBookDdc?: string;
  removedBookAuthor?: string;
  preservedPhysicalCopies: number;
  updatedTransactionsCount: number;
  backupId?: string;
  details: string;
}

export interface LibraryBackupSummary {
  id: string;
  createdAt: string; // ISO string
  reason: string;
  bookCount: number;
  copyCount: number;
  transactionCount: number;
}

export interface LibraryBackupSnapshot {
  summary: LibraryBackupSummary;
  state: LibraryState;
}

export interface ImportAuditMeta {
  totalSuppliedRows: number;
  totalVolumeRecords: number;
  totalDuplicateEntries: number;
  lastUpdatedAt: string;
}

export interface LibraryState {
  books: BookTitle[];
  copies: PhysicalCopy[];
  accessionRecords?: AccessionRecord[];
  accessionSequenceLast?: number;
  retiredAccessionNumbers?: number[];
  accessionEditHistory?: AccessionEditHistoryEntry[];
  students: StudentMember[];
  transactions: IssueTransaction[];
  exchanges: ExchangeRequest[];
  activities: ActivityLogItem[];
  editHistory: BookEditHistoryEntry[];
  duplicateReviewPairs?: DuplicateReviewPair[];
  duplicateAuditLogs?: DuplicateAuditLogEntry[];
  backupSummaries?: LibraryBackupSummary[];
  duplicateAuditCompletedAt?: string;
  importAuditMeta?: ImportAuditMeta;
  lastImportedFileName?: string;
  lastImportedAt?: string;
}

export interface BookAvailabilitySummary {
  totalCopies: number | null; // null when copyCountVerified is false
  trackedCopyRecords: number; // physical copy placeholders / unverified rows
  availableCopies: number;
  issuedCopies: number;
  damagedCopies: number;
  statusLabel:
    | 'Available'
    | 'All Copies Issued'
    | 'Unavailable'
    | 'Availability not verified';
  accessionNumbers: string[];
}

export type StaffRole = 'admin' | 'librarian' | 'viewer';

export interface StaffUserProfile {
  uid: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
  email?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CloudCounters {
  accessionSequenceLast: number;
  nextBookId: number;
  totalBooks: number;
  totalAccessions: number;
  totalAvailableAccessions: number;
  totalIssuedAccessions: number;
  retiredCount: number;
  migrationCompletedAt?: string;
  migrationVersion?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt?: string;
}

export interface EditConflictInfo<T> {
  recordLabel: string;
  clientVersion: number;
  serverVersion: number;
  updatedByName: string;
  updatedAt: string;
  serverRecord: T;
}

export interface MigrationProgress {
  stage: string;
  completed: number;
  total: number;
}

export interface MigrationVerificationReport {
  verifiedAt: string;
  localCounts: {
    books: number;
    copies: number;
    accessionRecords: number;
    retiredNumbers: number;
    students: number;
    transactions: number;
    exchanges: number;
  };
  cloudCounts: {
    books: number;
    copies: number;
    accessionRecords: number;
    retiredNumbers: number;
    students: number;
    transactions: number;
    exchanges: number;
  };
  sampleEnglishTitle?: string;
  sampleKannadaTitle?: string;
  allCountsMatched: boolean;
}

