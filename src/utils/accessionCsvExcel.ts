import * as XLSX from 'xlsx';
import {
  CreateAccessionPayload,
  getActiveNumericAccessionSet,
  getNextAccessionNumber,
  getRetiredAccessionSet,
  parsePositiveAccessionInt,
  todayIsoDate,
  validateOptionalDdc,
  validateProposedAccessionNumber,
} from '../services/accessionRegisterService';
import {
  ACCESSION_BOOK_STATUSES,
  ACCESSION_CONDITIONS,
  AccessionBookStatus,
  AccessionCondition,
  AccessionRecord,
  BOOK_CATEGORIES,
  BookCategory,
  BookLanguage,
  LibraryState,
} from '../types/library';

export const ACCESSION_TEMPLATE_HEADERS = [
  'Accession Number',
  'Book Name',
  'Kannada Book Name',
  'Author Name',
  'Kannada Author Name',
  'DDC Number',
  'Book Category',
  'Publisher',
  'Edition',
  'Year of Publication',
  'ISBN',
  'Language',
  'Shelf Location',
  'Date of Accession',
  'Physical Condition',
  'Book Status',
  'Notes',
] as const;

export interface ParsedAccessionImportRow {
  rowNumber: number;
  rawAccessionNumber: string;
  assignedAccessionNumber: number | null;
  wasAutoAssigned: boolean;
  bookTitle: string;
  bookTitleKannada?: string;
  authorName: string;
  authorNameKannada?: string;
  ddc: string;
  category?: BookCategory;
  publisher: string;
  edition: string;
  publicationYear: string;
  isbn: string;
  language?: BookLanguage;
  shelfLocation: string;
  dateOfAccession: string;
  condition: AccessionCondition;
  status: AccessionBookStatus;
  notes: string;
  errors: string[];
  warnings: string[];
  valid: boolean;
  payload?: CreateAccessionPayload;
}

export interface AccessionImportPreview {
  fileName: string;
  totalRows: number;
  validRows: ParsedAccessionImportRow[];
  invalidRows: ParsedAccessionImportRow[];
  allRows: ParsedAccessionImportRow[];
  detectedHeaders: string[];
}

function normalizeHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  if (tabCount > commaCount && tabCount >= semiCount) return '\t';
  if (semiCount > commaCount && commaCount === 0) return ';';
  return ',';
}

function parseDelimitedMatrix(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function findColumnIndex(headers: string[], aliases: string[]): number {
  const normHeaders = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const exact = normHeaders.findIndex((h) => h === alias);
    if (exact >= 0) return exact;
  }
  for (const alias of aliases) {
    const partial = normHeaders.findIndex((h) => h.includes(alias));
    if (partial >= 0) return partial;
  }
  return -1;
}

function matchCategory(raw: string): BookCategory | undefined {
  const clean = raw.trim().toLowerCase();
  if (!clean) return undefined;
  return BOOK_CATEGORIES.find((c) => c.toLowerCase() === clean);
}

function matchLanguage(raw: string): BookLanguage | undefined {
  const clean = raw.trim().toLowerCase();
  if (!clean) return undefined;
  if (clean === 'english' || clean === 'en') return 'English';
  if (clean === 'kannada' || clean === 'kn') return 'Kannada';
  if (clean === 'multilingual' || clean === 'bilingual' || clean === 'hindi' || clean === 'other') {
    return 'Multilingual';
  }
  return undefined;
}

function matchCondition(raw: string): AccessionCondition {
  const clean = raw.trim().toLowerCase();
  if (!clean) return 'Good';
  const matched = ACCESSION_CONDITIONS.find((c) => c.toLowerCase() === clean);
  return matched || 'Good';
}

function matchStatus(raw: string): AccessionBookStatus {
  const clean = raw.trim().toLowerCase();
  if (!clean) return 'Available';
  const matched = ACCESSION_BOOK_STATUSES.find((s) => s.toLowerCase() === clean);
  return matched || 'Available';
}

function normalizeDateCell(raw: string): string {
  const clean = raw.trim();
  if (!clean) return todayIsoDate();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  // Support DD/MM/YYYY or DD-MM-YYYY common in Indian school registers
  const dmy = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    return `${year}-${month}-${day}`;
  }
  return clean;
}

export function buildAccessionImportPreview(
  matrix: string[][],
  fileName: string,
  state: LibraryState
): AccessionImportPreview {
  if (matrix.length === 0) {
    return {
      fileName,
      totalRows: 0,
      validRows: [],
      invalidRows: [],
      allRows: [],
      detectedHeaders: [],
    };
  }

  const headers = matrix[0].map((h) => String(h ?? '').trim());
  const dataRows = matrix.slice(1).filter((r) => r.some((cell) => String(cell ?? '').trim() !== ''));

  const idxAcc = findColumnIndex(headers, [
    'accession number',
    'accession no',
    'acc no',
    'accession',
    'sl no',
  ]);
  const idxTitle = findColumnIndex(headers, [
    'book name',
    'book title',
    'english book name',
    'english title',
    'title',
    'name of the book',
    'name of book',
  ]);
  const idxTitleKannada = findColumnIndex(headers, [
    'kannada book name',
    'kannada title',
    'book title kannada',
    'title kannada',
    'kannada name',
  ]);
  const idxAuthor = findColumnIndex(headers, [
    'author name',
    'english author',
    'english author name',
    'author',
    'writer',
  ]);
  const idxAuthorKannada = findColumnIndex(headers, [
    'kannada author name',
    'kannada author',
    'author kannada',
    'author name kannada',
  ]);
  const idxDdc = findColumnIndex(headers, ['ddc number', 'ddc', 'call number', 'classification']);
  const idxCategory = findColumnIndex(headers, ['book category', 'category', 'subject']);
  const idxPublisher = findColumnIndex(headers, ['publisher', 'publisher name']);
  const idxEdition = findColumnIndex(headers, ['edition']);
  const idxYear = findColumnIndex(headers, ['year of publication', 'publication year', 'year']);
  const idxIsbn = findColumnIndex(headers, ['isbn']);
  const idxLanguage = findColumnIndex(headers, ['language', 'lang']);
  const idxShelf = findColumnIndex(headers, ['shelf location', 'shelf number', 'shelf', 'location']);
  const idxDate = findColumnIndex(headers, ['date of accession', 'accession date', 'date']);
  const idxCondition = findColumnIndex(headers, ['physical condition', 'condition']);
  const idxStatus = findColumnIndex(headers, ['book status', 'status']);
  const idxNotes = findColumnIndex(headers, ['notes', 'remarks', 'comments']);

  const readCell = (row: string[], idx: number): string =>
    idx >= 0 && idx < row.length ? String(row[idx] ?? '').trim() : '';

  // Reserve all valid explicit numeric accession numbers present in the file
  // so auto-assigned numbers for blank accession cells never collide with them.
  const activeSet = getActiveNumericAccessionSet(state);
  const retiredSet = getRetiredAccessionSet(state);
  const explicitInFile = new Set<number>();
  for (const row of dataRows) {
    const rawAcc = readCell(row, idxAcc);
    const parsed = parsePositiveAccessionInt(rawAcc);
    if (parsed !== null) {
      explicitInFile.add(parsed);
    }
  }

  let autoCursor = getNextAccessionNumber(state);
  const allocateAutoNumber = (batchUsed: Set<number>): number => {
    while (
      activeSet.has(autoCursor) ||
      retiredSet.has(autoCursor) ||
      explicitInFile.has(autoCursor) ||
      batchUsed.has(autoCursor)
    ) {
      autoCursor++;
    }
    const chosen = autoCursor;
    autoCursor++;
    return chosen;
  };

  const batchUsedNumbers = new Set<number>();
  const allRows: ParsedAccessionImportRow[] = [];

  dataRows.forEach((row, idx) => {
    const rowNumber = idx + 2; // Row 1 is headers
    const rawAcc = readCell(row, idxAcc);
    const bookTitle = readCell(row, idxTitle);
    const bookTitleKannada = readCell(row, idxTitleKannada);
    const authorName = readCell(row, idxAuthor);
    const authorNameKannada = readCell(row, idxAuthorKannada);
    const ddc = readCell(row, idxDdc);
    const rawCategory = readCell(row, idxCategory);
    const publisher = readCell(row, idxPublisher);
    const edition = readCell(row, idxEdition);
    const publicationYear = readCell(row, idxYear);
    const isbn = readCell(row, idxIsbn);
    const rawLanguage = readCell(row, idxLanguage);
    const shelfLocation = readCell(row, idxShelf);
    const dateOfAccession = normalizeDateCell(readCell(row, idxDate));
    const condition = matchCondition(readCell(row, idxCondition));
    const status = matchStatus(readCell(row, idxStatus));
    const notes = readCell(row, idxNotes);

    const errors: string[] = [];
    const warnings: string[] = [];

    if (!bookTitle) {
      errors.push('Missing required Book Name / Title.');
    }
    if (!authorName) {
      errors.push('Missing required Author Name (enter "Unknown" if unavailable).');
    }

    const ddcValidation = validateOptionalDdc(ddc);
    if (!ddcValidation.valid && ddcValidation.error) {
      errors.push(ddcValidation.error);
    }

    let assignedAccessionNumber: number | null = null;
    let wasAutoAssigned = false;

    if (rawAcc) {
      const parsedAcc = parsePositiveAccessionInt(rawAcc);
      if (parsedAcc === null) {
        errors.push(`Invalid Accession Number "${rawAcc}" (must be a positive whole number like 1, 2, 1050).`);
      } else {
        const check = validateProposedAccessionNumber(state, parsedAcc, batchUsedNumbers);
        if (!check.valid) {
          errors.push(check.error || `Duplicate or retired accession number ${parsedAcc}.`);
        } else {
          assignedAccessionNumber = parsedAcc;
        }
      }
    } else if (errors.length === 0) {
      assignedAccessionNumber = allocateAutoNumber(batchUsedNumbers);
      wasAutoAssigned = true;
      warnings.push(`Blank accession number will be auto-assigned as ${assignedAccessionNumber}.`);
    }

    const category = matchCategory(rawCategory);
    if (rawCategory && !category) {
      warnings.push(`Unrecognized category "${rawCategory}" will be inferred automatically.`);
    }

    const language = matchLanguage(rawLanguage);

    const valid = errors.length === 0 && assignedAccessionNumber !== null;
    if (valid && assignedAccessionNumber !== null) {
      batchUsedNumbers.add(assignedAccessionNumber);
    }

    const payload: CreateAccessionPayload | undefined =
      valid && assignedAccessionNumber !== null
        ? {
            customAccessionNumber: assignedAccessionNumber,
            bookTitle,
            bookTitleKannada: bookTitleKannada || undefined,
            authorName,
            authorNameKannada: authorNameKannada || undefined,
            ddc: ddc || undefined,
            category,
            publisher: publisher || undefined,
            edition: edition || undefined,
            publicationYear: publicationYear || undefined,
            isbn: isbn || undefined,
            language,
            shelfLocation: shelfLocation || undefined,
            dateOfAccession,
            condition,
            status,
            notes: notes || undefined,
          }
        : undefined;

    allRows.push({
      rowNumber,
      rawAccessionNumber: rawAcc,
      assignedAccessionNumber,
      wasAutoAssigned,
      bookTitle,
      bookTitleKannada: bookTitleKannada || undefined,
      authorName,
      authorNameKannada: authorNameKannada || undefined,
      ddc,
      category,
      publisher,
      edition,
      publicationYear,
      isbn,
      language,
      shelfLocation,
      dateOfAccession,
      condition,
      status,
      notes,
      errors,
      warnings,
      valid,
      payload,
    });
  });

  return {
    fileName,
    totalRows: allRows.length,
    validRows: allRows.filter((r) => r.valid),
    invalidRows: allRows.filter((r) => !r.valid),
    allRows,
    detectedHeaders: headers,
  };
}

export function parseAccessionDelimitedText(
  text: string,
  fileName: string,
  state: LibraryState
): AccessionImportPreview {
  const matrix = parseDelimitedMatrix(text);
  return buildAccessionImportPreview(matrix, fileName, state);
}

export function parseAccessionWorkbookBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string,
  state: LibraryState
): AccessionImportPreview {
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return buildAccessionImportPreview([], fileName, state);
  }
  const sheet = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: '',
  });
  const matrix: string[][] = rawRows.map((row) =>
    Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []
  );
  return buildAccessionImportPreview(matrix, fileName, state);
}

export async function parseAccessionFile(
  file: File,
  state: LibraryState
): Promise<AccessionImportPreview> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    return parseAccessionWorkbookBuffer(buffer, file.name, state);
  }
  const text = await file.text();
  return parseAccessionDelimitedText(text, file.name, state);
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildAccessionRegisterCsvString(records: AccessionRecord[]): string {
  const sorted = [...records].sort((a, b) => a.accessionNumber - b.accessionNumber);
  const lines = [
    ACCESSION_TEMPLATE_HEADERS.map(escapeCsvCell).join(','),
    ...sorted.map((r) =>
      [
        r.accessionNumber,
        r.bookTitle,
        r.bookTitleKannada || '',
        r.authorName,
        r.authorNameKannada || '',
        r.ddc || '',
        r.category || '',
        r.publisher || '',
        r.edition || '',
        r.publicationYear || '',
        r.isbn || '',
        r.language || '',
        r.shelfLocation || '',
        r.dateOfAccession,
        r.condition,
        r.status,
        r.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildAccessionRegisterWorkbook(records: AccessionRecord[]): XLSX.WorkBook {
  const sorted = [...records].sort((a, b) => a.accessionNumber - b.accessionNumber);
  const sheetRows: (string | number)[][] = [
    [...ACCESSION_TEMPLATE_HEADERS],
    ...sorted.map((r) => [
      r.accessionNumber,
      r.bookTitle,
      r.bookTitleKannada || '',
      r.authorName,
      r.authorNameKannada || '',
      r.ddc || '',
      r.category || '',
      r.publisher || '',
      r.edition || '',
      r.publicationYear || '',
      r.isbn || '',
      r.language || '',
      r.shelfLocation || '',
      r.dateOfAccession,
      r.condition,
      r.status,
      r.notes || '',
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!cols'] = [
    { wch: 18 },
    { wch: 36 },
    { wch: 30 },
    { wch: 24 },
    { wch: 24 },
    { wch: 12 },
    { wch: 22 },
    { wch: 22 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 28 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Accession Register');
  return wb;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportAccessionRegisterCsv(records: AccessionRecord[]): void {
  const csv = buildAccessionRegisterCsvString(records);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `st-dominics-accession-register-${todayIsoDate()}.csv`);
}

export function exportAccessionRegisterExcel(records: AccessionRecord[]): void {
  const wb = buildAccessionRegisterWorkbook(records);
  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `st-dominics-accession-register-${todayIsoDate()}.xlsx`);
}

export function downloadBlankAccessionTemplateCsv(): void {
  const csv = `\uFEFF${ACCESSION_TEMPLATE_HEADERS.map(escapeCsvCell).join(',')}\r\n`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, 'st-dominics-accession-register-template.csv');
}

export function downloadBlankAccessionTemplateExcel(): void {
  const wb = buildAccessionRegisterWorkbook([]);
  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, 'st-dominics-accession-register-template.xlsx');
}
