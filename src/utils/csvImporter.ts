import {
  BOOK_CATEGORIES,
  BookCategory,
  BookTitle,
  PhysicalCopy,
  VerificationStatus,
} from '../types/library';

export interface ParsedTabularData {
  headers: string[];
  rows: string[][];
  delimiter: ',' | '\t';
}

export interface ColumnMapping {
  bookNumber: number;
  title: number;
  author: number;
  accessionNumber: number;
  ddc: number;
  category: number;
  publisher: number;
  series: number;
  copies: number;
  verificationStatus: number;
  notes: number;
}

export interface ImportedRowPreview {
  rowIndex: number;
  bookNumber?: number;
  rawTitle: string;
  author: string;
  accessionNumber: string;
  ddc: string;
  category: BookCategory;
  publisher: string;
  series: string;
  explicitCopies: number | null; // null if unsupported / unverified in source
  verificationStatus: VerificationStatus;
  notes: string;
  action: 'IMPORT' | 'MERGE_COPY' | 'SKIP_PLACEHOLDER' | 'SKIP_DUPLICATE';
  reason?: string;
}

export interface ImportAuditSummary {
  totalRowsScanned: number;
  importedUniqueTitles: number;
  mergedCopiesIntoExisting: number;
  skippedPlaceholders: number;
  skippedDuplicatesWithoutCopyInfo: number;
  previews: ImportedRowPreview[];
}

const PLACEHOLDER_PATTERNS = [
  /^$/,
  /^[-–—_.?*]+$/,
  /^(n\/?a|na|none|nil|null|tbd|to be updated|pending|blank|empty|unknown)$/i,
  /^(placeholder|sample|test|example|dummy|untitled|no title)$/i,
  /^(book|title|row|entry|item)\s*#?\s*\d+$/i,
  /^\d+$/,
];

export function isPlaceholderTitle(title: string): boolean {
  const cleaned = title.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2) return true;
  return PLACEHOLDER_PATTERNS.some((rx) => rx.test(cleaned));
}

export function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ');
}

export function inferCategory(
  rawCategory: string,
  ddc: string,
  title: string
): BookCategory {
  const cat = rawCategory.trim().toLowerCase();
  const titleLower = title.toLowerCase();
  const ddcTrim = ddc.trim();

  // Direct category matches
  for (const valid of BOOK_CATEGORIES) {
    if (valid.toLowerCase() === cat) return valid;
  }

  if (cat.includes('kannada') || /[\u0C80-\u0CFF]/.test(title)) {
    return 'Kannada Books';
  }
  if (cat.includes('science') && !cat.includes('social')) {
    return 'Science';
  }
  if (cat.includes('social') || cat.includes('civic') || cat.includes('geograph') || cat.includes('econom')) {
    return 'Social Science';
  }
  if (cat.includes('history') || cat.includes('biograph')) {
    return 'History';
  }
  if (cat.includes('quiz') || cat.includes('gk') || cat.includes('general knowledge')) {
    return 'General Knowledge & Quiz';
  }
  if (cat.includes('story') || cat.includes('stories') || cat.includes('literature') || cat.includes('fiction') || cat.includes('novel') || cat.includes('poem')) {
    return 'Stories & Literature';
  }
  if (cat.includes('ref') || cat.includes('dict') || cat.includes('encycl') || cat.includes('atlas')) {
    return 'Reference Books';
  }

  // DDC inference if present
  const ddcMatch = ddcTrim.match(/^(\d{1,3})/);
  if (ddcMatch) {
    const num = parseInt(ddcMatch[1], 10);
    if (num >= 500 && num < 600) return 'Science';
    if (num >= 900 && num < 1000) return 'History';
    if (num >= 300 && num < 400) return 'Social Science';
    if (num >= 800 && num < 900) return 'Stories & Literature';
    if (num >= 400 && num < 500) return 'Reference Books';
    if (num >= 30 && num < 40) return 'Reference Books';
  }

  // Subtle title hints
  if (titleLower.includes('dictionary') || titleLower.includes('encyclopedia') || titleLower.includes('atlas')) {
    return 'Reference Books';
  }
  if (titleLower.includes('quiz') || titleLower.includes('general knowledge')) {
    return 'General Knowledge & Quiz';
  }

  return 'Others';
}

/**
 * Parses CSV or TSV (tab-separated copy-paste from Word/Excel).
 */
export function parseDelimitedText(input: string): ParsedTabularData {
  const text = input.replace(/^\uFEFF/, '').trim();
  if (!text) {
    return { headers: [], rows: [], delimiter: ',' };
  }

  // Detect delimiter from first non-empty line
  const firstLineEnd = text.search(/\r?\n/);
  const firstLine = firstLineEnd === -1 ? text : text.slice(0, firstLineEnd);
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter: ',' | '\t' = tabCount > commaCount ? '\t' : ',';

  const records: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField.trim());
        records.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField.trim());
        records.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    records.push(currentRow);
  }

  const nonEmptyRecords = records.filter((r) => r.some((cell) => cell.trim() !== ''));
  if (nonEmptyRecords.length === 0) {
    return { headers: [], rows: [], delimiter };
  }

  return {
    headers: nonEmptyRecords[0],
    rows: nonEmptyRecords.slice(1),
    delimiter,
  };
}

export function guessColumnMapping(headers: string[]): ColumnMapping {
  const lower = headers.map((h) => h.toLowerCase().trim());

  const findIndex = (keywords: string[]): number =>
    lower.findIndex((h) => keywords.some((kw) => h.includes(kw)));

  return {
    bookNumber: findIndex(['book no', 'book number', 'no.', 'sl no', 'serial']),
    title: findIndex(['title', 'book name', 'name of book', 'book_title']),
    author: findIndex(['author', 'writer', 'editor']),
    accessionNumber: findIndex(['accession', 'acc no', 'acc_no', 'register no']),
    ddc: findIndex(['ddc', 'dewey', 'call no', 'classification']),
    category: findIndex(['category', 'subject', 'genre', 'section']),
    publisher: findIndex(['publisher', 'pub']),
    series: findIndex(['series', 'set']),
    copies: findIndex(['cop', 'qty', 'quantity', 'count']),
    verificationStatus: findIndex(['verif', 'status']),
    notes: findIndex(['note', 'remark', 'comment', 'condition']),
  };
}

export function analyzeImportRows(
  parsed: ParsedTabularData,
  mapping: ColumnMapping,
  existingBooks: BookTitle[],
  existingCopies: PhysicalCopy[]
): ImportAuditSummary {
  const existingMap = new Map<string, BookTitle>();
  for (const b of existingBooks) {
    existingMap.set(normalizeTitleKey(b.title), b);
  }

  const existingAccessions = new Set(
    existingCopies
      .map((c) => c.accessionNumber.trim().toLowerCase())
      .filter(Boolean)
  );

  const seenInBatch = new Map<string, { title: string; hasCopySupport: boolean }>();
  const previews: ImportedRowPreview[] = [];

  let importedUniqueTitles = 0;
  let mergedCopiesIntoExisting = 0;
  let skippedPlaceholders = 0;
  let skippedDuplicatesWithoutCopyInfo = 0;

  parsed.rows.forEach((row, idx) => {
    const get = (colIdx: number): string =>
      colIdx >= 0 && colIdx < row.length ? (row[colIdx] || '').trim() : '';

    const rawBookNumber = get(mapping.bookNumber);
    const parsedBookNum = rawBookNumber && /^\d+$/.test(rawBookNumber) ? parseInt(rawBookNumber, 10) : undefined;
    const rawTitle = get(mapping.title);
    const author = get(mapping.author);
    const accessionNumber = get(mapping.accessionNumber);
    const ddc = get(mapping.ddc);
    const rawCat = get(mapping.category);
    const publisher = get(mapping.publisher);
    const series = get(mapping.series);
    const rawCopies = get(mapping.copies);
    const rawVerif = get(mapping.verificationStatus);
    const notes = get(mapping.notes);

    // Check repeated header row
    if (
      mapping.title >= 0 &&
      rawTitle.toLowerCase() === (parsed.headers[mapping.title] || '').toLowerCase()
    ) {
      skippedPlaceholders++;
      previews.push({
        rowIndex: idx + 2,
        bookNumber: parsedBookNum,
        rawTitle: rawTitle || '(Empty)',
        author,
        accessionNumber,
        ddc,
        category: 'Others',
        publisher,
        series,
        explicitCopies: null,
        verificationStatus: 'Needs verification',
        notes,
        action: 'SKIP_PLACEHOLDER',
        reason: 'Repeated header row',
      });
      return;
    }

    if (isPlaceholderTitle(rawTitle)) {
      skippedPlaceholders++;
      previews.push({
        rowIndex: idx + 2,
        bookNumber: parsedBookNum,
        rawTitle: rawTitle || '(Blank row)',
        author,
        accessionNumber,
        ddc,
        category: 'Others',
        publisher,
        series,
        explicitCopies: null,
        verificationStatus: 'Needs verification',
        notes,
        action: 'SKIP_PLACEHOLDER',
        reason: 'Placeholder or missing identifiable book title',
      });
      return;
    }

    // Parse explicit copy count only if explicitly a positive integer in source
    let explicitCopies: number | null = null;
    if (rawCopies) {
      const parsedNum = parseInt(rawCopies, 10);
      if (!Number.isNaN(parsedNum) && parsedNum > 0 && /^\d+$/.test(rawCopies.trim())) {
        explicitCopies = parsedNum;
      }
    }
    const hasVerifiedAccession =
      accessionNumber.length > 0 && !isPlaceholderTitle(accessionNumber);

    const category = inferCategory(rawCat, ddc, rawTitle);

    const lowerVerif = rawVerif.toLowerCase();
    let verificationStatus: VerificationStatus = 'Verified';
    if (lowerVerif === 'provisional') {
      verificationStatus = 'Provisional';
    } else if (lowerVerif.includes('author')) {
      verificationStatus = 'Author to be confirmed';
    } else if (lowerVerif.includes('title')) {
      verificationStatus = 'Title to be confirmed';
    } else if (lowerVerif.includes('ddc')) {
      verificationStatus = 'DDC to be confirmed';
    } else if (
      lowerVerif.includes('need') ||
      lowerVerif.includes('unverif') ||
      lowerVerif.includes('check')
    ) {
      verificationStatus = 'Needs verification';
    } else if (!author || author === 'Author to be confirmed') {
      verificationStatus = 'Author to be confirmed';
    } else if (!ddc) {
      verificationStatus = 'DDC to be confirmed';
    } else if (!explicitCopies && !hasVerifiedAccession) {
      verificationStatus = 'Provisional';
    }

    const titleKey = normalizeTitleKey(rawTitle);
    const existingBook = existingMap.get(titleKey);
    const batchEntry = seenInBatch.get(titleKey);

    if (existingBook || batchEntry) {
      const accessionIsNew =
        hasVerifiedAccession &&
        !existingAccessions.has(accessionNumber.toLowerCase());

      if (accessionIsNew || (explicitCopies !== null && explicitCopies > 0 && accessionNumber)) {
        if (hasVerifiedAccession) {
          existingAccessions.add(accessionNumber.toLowerCase());
        }
        mergedCopiesIntoExisting++;
        previews.push({
          rowIndex: idx + 2,
          bookNumber: parsedBookNum,
          rawTitle,
          author,
          accessionNumber,
          ddc,
          category,
          publisher,
          series,
          explicitCopies: explicitCopies ?? 1,
          verificationStatus,
          notes,
          action: 'MERGE_COPY',
          reason: 'Matching title with distinct accession/copy info — attaches physical copy',
        });
        return;
      }
    }

    if (hasVerifiedAccession) {
      existingAccessions.add(accessionNumber.toLowerCase());
    }
    seenInBatch.set(titleKey, {
      title: rawTitle,
      hasCopySupport: explicitCopies !== null || hasVerifiedAccession,
    });
    importedUniqueTitles++;

    previews.push({
      rowIndex: idx + 2,
      bookNumber: parsedBookNum,
      rawTitle,
      author: author || 'Author to be confirmed',
      accessionNumber: hasVerifiedAccession ? accessionNumber : '',
      ddc,
      category,
      publisher,
      series,
      explicitCopies: explicitCopies ?? (hasVerifiedAccession ? 1 : null),
      verificationStatus,
      notes,
      action: 'IMPORT',
    });
  });

  return {
    totalRowsScanned: parsed.rows.length,
    importedUniqueTitles,
    mergedCopiesIntoExisting,
    skippedPlaceholders,
    skippedDuplicatesWithoutCopyInfo,
    previews,
  };
}

export const SAMPLE_CSV_TEMPLATE = [
  'Book No,Accession No,Title,Author,DDC,Category,Publisher,Series,Copies,Verification Status,Notes',
  '1,101,Wings of Fire,A. P. J. Abdul Kalam,925,History,,,2,Verified,From school register page 1',
  '2,102,Mookajjiya Kanasugalu,K. Shivaram Karanth,894.814,Kannada Books,,,1,Verified,',
  '3,,General Science Quiz Book,Author to be confirmed,,General Knowledge & Quiz,,Wonder Kids,,Author to be confirmed,Author and DDC missing in manual entry',
  '---,,Placeholder Row,,,,,,,,Should be excluded automatically on import',
].join('\n');
