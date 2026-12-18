import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  FileSpreadsheet,
  Loader2,
  LogIn,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import { BatchedImportResult } from '../services/firestoreLibraryService';
import {
  AccessionImportPreview,
  downloadBlankAccessionTemplateCsv,
  downloadBlankAccessionTemplateExcel,
  parseAccessionDelimitedText,
  parseAccessionFile,
} from '../utils/accessionCsvExcel';

interface AccessionImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportComplete?: () => void;
}

export const AccessionImportModal: React.FC<AccessionImportModalProps> = ({
  open,
  onClose,
  onImportComplete,
}) => {
  const { user, isStaff, signInWithGoogle } = useAuth();
  const { state, importAccessionRecordsBatchedAsync, notify } = useLibrary();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [pastedText, setPastedText] = useState('');
  const [preview, setPreview] = useState<AccessionImportPreview | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [filterView, setFilterView] = useState<'all' | 'valid' | 'errors'>('all');

  // Batched cloud import progress & result
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [importReport, setImportReport] = useState<BatchedImportResult | null>(null);

  if (!open) return null;

  const resetAndClose = () => {
    if (isImporting) return;
    setPreview(null);
    setPastedText('');
    setParseError(null);
    setFilterView('all');
    setProgress(null);
    setImportReport(null);
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsing(true);
    setParseError(null);
    setImportReport(null);
    try {
      const result = await parseAccessionFile(file, state);
      if (result.totalRows === 0) {
        setParseError(
          'No data rows were found in the uploaded file. Ensure row 1 contains headers such as Accession Number, Book Name, and Author Name.'
        );
        setPreview(null);
      } else {
        setPreview(result);
        setFilterView(result.invalidRows.length > 0 ? 'all' : 'valid');
      }
    } catch {
      setParseError(
        'Could not read the selected file. Please upload a valid .csv, .tsv, .xlsx, or .xls file.'
      );
      setPreview(null);
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleParsePasted = () => {
    const trimmed = pastedText.trim();
    if (!trimmed) {
      setParseError('Paste header and data rows separated by commas or tabs first.');
      return;
    }
    setParseError(null);
    setImportReport(null);
    const result = parseAccessionDelimitedText(trimmed, 'Pasted Register Table', state);
    if (result.totalRows === 0) {
      setParseError(
        'No data rows were detected. Include a header row (e.g., Accession Number, Book Name, Author Name) followed by your book entries.'
      );
      setPreview(null);
      return;
    }
    setPreview(result);
    setFilterView('all');
  };

  const handleConfirmImport = async () => {
    if (!preview || preview.validRows.length === 0 || isImporting) return;
    const rowsToImport = preview.validRows
      .filter((r) => Boolean(r.payload))
      .map((r) => ({
        rowNumber: r.rowNumber,
        payload: r.payload!,
      }));

    if (rowsToImport.length === 0) {
      notify('error', 'There are no valid rows ready to import.');
      return;
    }

    setIsImporting(true);
    setImportReport(null);
    setProgress({ done: 0, total: rowsToImport.length });
    try {
      const result = await importAccessionRecordsBatchedAsync(
        rowsToImport,
        preview.fileName,
        (done, total) => setProgress({ done, total })
      );
      setImportReport(result);
      if (onImportComplete) {
        onImportComplete();
      }
      if (result.errors.length === 0 && result.importedCount > 0) {
        // Keep report briefly visible so librarian can verify imported count
        setPreview(null);
      }
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred during batched import.'
      );
    } finally {
      setIsImporting(false);
    }
  };

  const displayedRows = preview
    ? filterView === 'valid'
      ? preview.validRows
      : filterView === 'errors'
      ? preview.invalidRows
      : preview.allRows
    : [];

  const progressPct =
    progress && progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2342]/45 p-4 backdrop-blur-[1px] print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="accession-import-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#E6E1D6] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] bg-[#FAF8F4] px-6 py-4">
          <div className="min-w-0">
            <h2
              id="accession-import-title"
              className="font-serif text-lg font-bold text-[#0F2342]"
            >
              Import Accession Register (CSV / Excel)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Import physical register entries (including English &amp; Kannada columns) in safe
              batches. Duplicate or retired accession numbers are automatically blocked.
            </p>
          </div>
          <button
            type="button"
            disabled={isImporting}
            onClick={resetAndClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-[#ECE7DC] hover:text-[#0F2342] disabled:opacity-40"
            aria-label="Close import modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Cloud Sync Authorization Notice */}
          {!isStaff && (
            <div className="flex flex-col gap-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-[#92400E]">
                <p className="font-semibold">
                  {user
                    ? 'Your account currently has Viewer access'
                    : 'Sign in with an authorized Staff account for shared Cloud Import'}
                </p>
                <p className="mt-0.5">
                  {user
                    ? 'Ask the Head Librarian / Admin to grant Librarian or Admin role to import directly into the shared cloud database. Local browser import remains available for offline preview.'
                    : 'Sign in with Google to save imported rows atomically to the shared multi-user Firestore database.'}
                </p>
              </div>
              {!user && (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2342] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#19355F] whitespace-nowrap shrink-0"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign In with Google
                </button>
              )}
            </div>
          )}

          {/* Blank Template Downloads */}
          <div className="flex flex-col gap-3 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#0F2342]">
                Need a clean register spreadsheet template?
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Download a blank template containing only the standard column headers (including
                optional Kannada Book Name &amp; Kannada Author Name, zero sample books). Leave
                Accession Number blank to auto-assign sequentially.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={downloadBlankAccessionTemplateCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs font-medium text-[#0F2342] hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5 text-[#0D7377]" />
                Blank CSV Template
              </button>
              <button
                type="button"
                onClick={downloadBlankAccessionTemplateExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs font-medium text-[#0F2342] hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#0D7377]" />
                Blank Excel (.xlsx)
              </button>
            </div>
          </div>

          {/* Live Batch Import Progress */}
          {isImporting && progress && (
            <div className="rounded-lg border border-[#B8DDD9] bg-[#F2F8F8] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#0F2342]">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#0D7377]" />
                  Importing records in safe cloud batches ({progress.done.toLocaleString()} /{' '}
                  {progress.total.toLocaleString()})...
                </span>
                <span className="font-mono tabular-nums text-[#0D7377]">{progressPct}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white border border-[#DCD6C8]">
                <div
                  className="h-full bg-[#0D7377] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-600">
                Please keep this window open until all batches finish saving. Existing records and
                retired accession numbers are checked automatically on the server.
              </p>
            </div>
          )}

          {/* Post-Import Summary & Error Report */}
          {importReport && !isImporting && (
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#15803D] shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-[#14532D]">
                      Batched Import Finished
                    </p>
                    <p className="mt-0.5 text-xs text-[#166534]">
                      Successfully imported{' '}
                      <strong className="font-mono tabular-nums">
                        {importReport.importedCount.toLocaleString()}
                      </strong>{' '}
                      accession {importReport.importedCount === 1 ? 'record' : 'records'}
                      {importReport.skippedCount > 0
                        ? ` · ${importReport.skippedCount.toLocaleString()} skipped due to server-side duplicate/validation checks.`
                        : ' with zero errors.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="rounded-lg bg-[#0D7377] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A5C60] whitespace-nowrap shrink-0"
                >
                  Done
                </button>
              </div>

              {importReport.errors.length > 0 && (
                <div className="max-h-48 overflow-auto rounded-lg border border-[#FECACA] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 border-b border-[#FECACA] bg-[#FEF2F2] text-[11px] font-semibold text-[#991B1B]">
                      <tr>
                        <th className="px-3 py-1.5">Row</th>
                        <th className="px-3 py-1.5">Acc. No.</th>
                        <th className="px-3 py-1.5">Book Name</th>
                        <th className="px-3 py-1.5">Reason Skipped</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#FEE2E2]">
                      {importReport.errors.slice(0, 200).map((err, idx) => (
                        <tr key={`${err.rowNumber}-${idx}`}>
                          <td className="px-3 py-1.5 font-mono text-slate-600 tabular-nums">
                            {err.rowNumber}
                          </td>
                          <td className="px-3 py-1.5 font-mono text-[#0F2342] tabular-nums">
                            {err.accessionNumber ?? '—'}
                          </td>
                          <td className="px-3 py-1.5 font-medium text-[#102036]">{err.bookTitle}</td>
                          <td className="px-3 py-1.5 text-[#B91C1C]">{err.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Input Mode Tabs */}
          {!isImporting && (
            <>
              <div className="flex items-center gap-2 border-b border-[#E6E1D6]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('file');
                    setParseError(null);
                  }}
                  className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    mode === 'file'
                      ? 'border-[#0D7377] text-[#0F2342]'
                      : 'border-transparent text-slate-500 hover:text-[#0F2342]'
                  }`}
                >
                  Upload CSV / Excel File
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('paste');
                    setParseError(null);
                  }}
                  className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    mode === 'paste'
                      ? 'border-[#0D7377] text-[#0F2342]'
                      : 'border-transparent text-slate-500 hover:text-[#0F2342]'
                  }`}
                >
                  Paste Tabular Data
                </button>
              </div>

              {mode === 'file' ? (
                <div className="rounded-lg border border-dashed border-[#C7C0B0] bg-[#FAF8F4]/70 p-6 text-center">
                  <Upload className="mx-auto h-7 w-7 text-[#0D7377]" />
                  <p className="mt-2 text-sm font-medium text-[#0F2342]">
                    Choose a CSV or Excel workbook from your computer
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Supports UTF-8 English &amp; Kannada text in .csv, .tsv, .xlsx, and .xls files
                    up to 5,000+ rows.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.tsv,.txt,.xlsx,.xls"
                    onChange={handleFileChange}
                    className="sr-only"
                    id="accession-file-upload"
                  />
                  <label
                    htmlFor="accession-file-upload"
                    className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0F2342] px-4 py-2 text-sm font-medium text-white hover:bg-[#19355F] whitespace-nowrap"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    {isParsing ? 'Reading file...' : 'Select File to Preview'}
                  </label>
                </div>
              ) : (
                <div className="space-y-3">
                  <label
                    htmlFor="accession-paste-area"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Paste rows copied from Excel, Google Sheets, or CSV (include the header row
                    first)
                  </label>
                  <textarea
                    id="accession-paste-area"
                    rows={6}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder={
                      'Accession Number,Book Name,Kannada Book Name,Author Name\n1,Title of Book,,Author Name'
                    }
                    className="w-full rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] p-3 font-mono text-xs text-[#102036] focus:border-[#0D7377] focus:bg-white focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleParsePasted}
                      className="rounded-lg bg-[#0F2342] px-4 py-2 text-xs font-medium text-white hover:bg-[#19355F] whitespace-nowrap"
                    >
                      Validate &amp; Preview Pasted Rows
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {parseError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{parseError}</p>
            </div>
          )}

          {/* Validation & Preview Table */}
          {preview && !isImporting && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#E6E1D6] bg-white p-3.5">
                  <p className="text-xs font-medium text-slate-500">Rows Read</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#0F2342] tabular-nums">
                    {preview.totalRows.toLocaleString()}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">{preview.fileName}</p>
                </div>
                <div className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3.5">
                  <p className="text-xs font-medium text-[#166534]">Valid &amp; Ready to Import</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#14532D] tabular-nums">
                    {preview.validRows.length.toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#166534]">
                    {isStaff
                      ? 'Saved in 40-row cloud batches with duplicate checks'
                      : 'Checked against local active & retired numbers'}
                  </p>
                </div>
                <div
                  className={`rounded-lg border p-3.5 ${
                    preview.invalidRows.length > 0
                      ? 'border-[#FECACA] bg-[#FEF2F2]'
                      : 'border-[#E6E1D6] bg-[#FAF8F4]'
                  }`}
                >
                  <p
                    className={`text-xs font-medium ${
                      preview.invalidRows.length > 0 ? 'text-[#991B1B]' : 'text-slate-500'
                    }`}
                  >
                    Rows with Errors (Skipped)
                  </p>
                  <p
                    className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                      preview.invalidRows.length > 0 ? 'text-[#991B1B]' : 'text-[#0F2342]'
                    }`}
                  >
                    {preview.invalidRows.length.toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Duplicates or missing required fields are blocked
                  </p>
                </div>
              </div>

              {/* Filter Tabs for Preview */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setFilterView('all')}
                    className={`rounded-md border px-3 py-1 font-medium whitespace-nowrap ${
                      filterView === 'all'
                        ? 'border-[#0F2342] bg-[#0F2342] text-white'
                        : 'border-[#DCD6C8] bg-white text-slate-700 hover:bg-[#FAF8F4]'
                    }`}
                  >
                    All ({preview.totalRows})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterView('valid')}
                    className={`rounded-md border px-3 py-1 font-medium whitespace-nowrap ${
                      filterView === 'valid'
                        ? 'border-[#0D7377] bg-[#0D7377] text-white'
                        : 'border-[#DCD6C8] bg-white text-slate-700 hover:bg-[#FAF8F4]'
                    }`}
                  >
                    Valid ({preview.validRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterView('errors')}
                    className={`rounded-md border px-3 py-1 font-medium whitespace-nowrap ${
                      filterView === 'errors'
                        ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
                        : 'border-[#DCD6C8] bg-white text-slate-700 hover:bg-[#FAF8F4]'
                    }`}
                  >
                    Errors ({preview.invalidRows.length})
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  Showing up to 200 preview rows below. All valid rows are imported in batches on
                  confirmation.
                </p>
              </div>

              <div className="max-h-72 overflow-auto rounded-lg border border-[#E6E1D6]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#E6E1D6] bg-[#FAF8F4] text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Acc. No.</th>
                      <th className="px-3 py-2">Book Name</th>
                      <th className="px-3 py-2">Author Name</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {displayedRows.slice(0, 200).map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={row.valid ? 'bg-white' : 'bg-[#FEF2F2]/60'}
                      >
                        <td className="px-3 py-2 font-mono text-slate-500 tabular-nums">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-[#0F2342] tabular-nums">
                          {row.assignedAccessionNumber !== null ? (
                            <span>
                              {row.assignedAccessionNumber}
                              {row.wasAutoAssigned ? (
                                <span className="ml-1 font-sans text-[10px] font-normal text-[#0D7377]">
                                  (auto)
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <span className="text-[#B91C1C]">{row.rawAccessionNumber || '—'}</span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-medium text-[#102036]">
                          <div>
                            {row.bookTitle || <span className="italic text-[#B91C1C]">Missing</span>}
                          </div>
                          {row.bookTitleKannada && (
                            <div className="text-[11px] font-normal text-slate-500">
                              {row.bookTitleKannada}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          <div>
                            {row.authorName || (
                              <span className="italic text-[#B91C1C]">Missing</span>
                            )}
                          </div>
                          {row.authorNameKannada && (
                            <div className="text-[11px] text-slate-500">
                              {row.authorNameKannada}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{row.status}</td>
                        <td className="px-3 py-2">
                          {row.valid ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[#15803D]">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              {row.warnings.length > 0 ? row.warnings[0] : 'Ready'}
                            </span>
                          ) : (
                            <span className="inline-flex items-start gap-1 text-[#B91C1C]">
                              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>{row.errors.join(' ')}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E1D6] bg-[#FAF8F4] px-6 py-3.5">
          <p className="text-xs text-slate-500">
            Multiple copies with the same title receive separate accession rows and are never merged.
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isImporting}
              onClick={resetAndClose}
              className="rounded-lg border border-[#DCD6C8] bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {importReport ? 'Close' : 'Cancel'}
            </button>
            {preview && preview.validRows.length > 0 && (
              <button
                type="button"
                disabled={isImporting}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0D7377] px-4 py-2 text-sm font-medium text-white hover:bg-[#0A5C60] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Importing...
                  </>
                ) : (
                  <>
                    <CloudUpload className="h-4 w-4" />
                    {isStaff ? 'Confirm Cloud Import' : 'Confirm Local Import'} (
                    {preview.validRows.length.toLocaleString()}{' '}
                    {preview.validRows.length === 1 ? 'Record' : 'Records'})
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
