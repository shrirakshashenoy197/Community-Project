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
  | 'book-details'
  | 'issue-return'
  | 'exchange'
  | 'students'
  | 'admin'
  | 'reports'
  | 'about';

export interface BookTitle {
  id: number;
  bookNumber?: number; // Supplied register/catalogue book number (e.g. 1–135)
  title: string;
  author: string; // Primary author, or "Author to be confirmed" / "Unidentified" / empty when unknown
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
  researchCitations?: ResearchCitation[];
  researchDate?: string; // YYYY-MM-DD
  researchConfidence?: 'High' | 'Medium' | 'Low' | 'Unverified';
  researchNotes?: string;
  notes?: string;
  addedAt: string; // YYYY-MM-DD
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
    | 'MEMBER_ADD'
    | 'EXCHANGE_UPDATE';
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
  changeSource: 'Single Edit' | 'Bulk Edit' | 'Undo' | 'Bibliographic Research';
}

export interface RecentEditUndoSnapshot {
  label: string;
  previousBooks: BookTitle[];
  previousCopies: PhysicalCopy[];
  createdAt: string;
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
  students: StudentMember[];
  transactions: IssueTransaction[];
  exchanges: ExchangeRequest[];
  activities: ActivityLogItem[];
  editHistory: BookEditHistoryEntry[];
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
