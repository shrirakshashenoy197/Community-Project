import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  Info,
  Upload,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { BOOK_CATEGORIES, BookCategory } from '../types/library';
import { downloadTextFile } from '../utils/csvExporter';
import {
  analyzeImportRows,
  ColumnMapping,
  guessColumnMapping,
  ImportedRowPreview,
  parseDelimitedText,
  SAMPLE_CSV_TEMPLATE,
} from '../utils/csvImporter';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const CsvImportModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { state, hasDemoRecords, importCatalogueRecords, notify } = useLibrary();

  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('manual-paste.csv');
  const [clearDemo, setClearDemo] = useState(true);
  const [customMapping, setCustomMapping] = useState<ColumnMapping | null>(null);
  const [categoryOverrides, setCategoryOverrides] = useState<Record<number, BookCategory>>({});

  const parsed = useMemo(() => parseDelimitedText(rawText), [rawText]);

  const effectiveMapping = useMemo<ColumnMapping>(() => {
    if (customMapping) return customMapping;
    return guessColumnMapping(parsed.headers);
  }, [customMapping, parsed.headers]);

  const audit = useMemo(() => {
    if (parsed.rows.length === 0 || effectiveMapping.title < 0) return null;
    const base = analyzeImportRows(
      parsed,
      effectiveMapping,
      clearDemo ? state.books.filter((b) => !b.isDemo) : state.books,
      clearDemo ? state.copies.filter((c) => !c.isDemo) : state.copies
    );
    const updatedPreviews: ImportedRowPreview[] = base.previews.map((p) =>
      categoryOverrides[p.rowIndex]
        ? { ...p, category: categoryOverrides[p.rowIndex] }
        : p
    );
    return { ...base, previews: updatedPreviews };
  }, [parsed, effectiveMapping, clearDemo, state.books, state.copies, categoryOverrides]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.name.toLowerCase().endsWith('.docx')) {
      notify(
        'error',
        'Direct .docx binary files cannot be parsed reliably in browser without risking skipped rows. Open the .docx in Word/Google Docs, copy the table and paste it below, or save it as .csv.'
      );
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRawText(text);
      setFileName(file.name);
      setCustomMapping(null);
      setCategoryOverrides({});
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCommit = () => {
    if (!audit || (audit.importedUniqueTitles === 0 && audit.mergedCopiesIntoExisting === 0)) {
      notify('error', 'No valid book rows found to import.');
      return;
    }
    importCatalogueRecords(audit.previews, fileName, clearDemo && hasDemoRecords);
    setRawText('');
    setCustomMapping(null);
    setCategoryOverrides({});
    onClose();
  };

  const updateMappingField = (field: keyof ColumnMapping, colIndex: number) => {
    setCustomMapping({
      ...effectiveMapping,
      [field]: colIndex,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2342]/45 p-3 sm:p-6 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#E6E1D6] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E1D6] bg-[#FAF8F4] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0D7377] text-white">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 id="csv-import-title" className="text-base font-semibold text-[#0F2342]">
                Import Book Records (CSV or Word/Excel Table Paste)
              </h2>
              <p className="text-xs text-slate-600">
                Excludes placeholder rows, deduplicates titles, and preserves verified copy counts only.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
            aria-label="Close import modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Instructions for DOCX conversion */}
          <div className="rounded-lg border border-[#D8E5E5] bg-[#F2F8F8] p-4 text-sm text-[#102036]">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" />
              <div className="space-y-1.5">
                <p className="font-medium text-[#0F2342]">
                  Importing from St_Dominics_Expanded_Working_List_381_Rows.docx
                </p>
                <p className="text-xs leading-relaxed text-slate-700">
                  To ensure zero rows are silently dropped or misread from Word XML: either{' '}
                  <strong>1)</strong> open the working document in Word/LibreOffice/Google Docs, select the table rows and{' '}
                  <strong>Copy &amp; Paste</strong> directly into the box below, or{' '}
                  <strong>2)</strong> copy into Excel/Sheets and save as <strong>CSV (UTF-8)</strong> then upload below.
                </p>
                <button
                  type="button"
                  onClick={() => downloadTextFile('st_dominics_import_template.csv', SAMPLE_CSV_TEMPLATE)}
                  className="inline-flex items-center gap-1.5 pt-1 text-xs font-medium text-[#0D7377] hover:underline"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download sample CSV template
                </button>
              </div>
            </div>
          </div>

          {/* File upload + Paste box */}
          <div className="grid gap-4 md:grid-cols-3">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#B7C2CE] bg-[#FAF8F4] p-5 text-center transition-colors hover:border-[#0D7377] hover:bg-[#F2F8F8]">
              <Upload className="mb-2 h-6 w-6 text-[#0D7377]" />
              <span className="text-sm font-medium text-[#0F2342]">Upload CSV / TSV File</span>
              <span className="mt-1 text-xs text-slate-500">UTF-8 .csv or .tsv</span>
              <input
                type="file"
                accept=".csv,.tsv,.txt,.docx"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            <div className="md:col-span-2">
              <label htmlFor="paste-csv-input" className="mb-1.5 block text-xs font-medium text-slate-700">
                Or paste CSV / copied Word or Excel table cells directly:
              </label>
              <textarea
                id="paste-csv-input"
                rows={4}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setFileName('pasted-working-list.csv');
                  setCustomMapping(null);
                  setCategoryOverrides({});
                }}
                placeholder={'Accession No\tTitle\tAuthor\tDDC\tCategory\tCopies\n101\tWings of Fire\tA. P. J. Abdul Kalam\t925\tHistory\t2'}
                className="w-full rounded-lg border border-[#DCD6C8] bg-white p-3 font-mono text-xs text-slate-800 focus:border-[#0D7377] focus:outline-none"
              />
            </div>
          </div>

          {/* Column Mapper */}
          {parsed.headers.length > 0 && (
            <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-4">
              <h3 className="mb-3 text-xs font-semibold tracking-wide text-[#0F2342]">
                Column Mapping ({parsed.delimiter === '\t' ? 'Tab-Separated Table' : 'Comma-Separated CSV'})
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    ['bookNumber', 'Book No'],
                    ['title', 'Book Title *'],
                    ['author', 'Author'],
                    ['accessionNumber', 'Accession No'],
                    ['ddc', 'DDC Number'],
                    ['category', 'Category / Subject'],
                    ['publisher', 'Publisher'],
                    ['series', 'Series'],
                    ['copies', 'Copy Count'],
                    ['verificationStatus', 'Verification'],
                    ['notes', 'Notes'],
                  ] as [keyof ColumnMapping, string][]
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      {label}
                    </label>
                    <select
                      value={effectiveMapping[key]}
                      onChange={(e) => updateMappingField(key, parseInt(e.target.value, 10))}
                      className="w-full rounded-md border border-[#DCD6C8] bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#0D7377] focus:outline-none"
                    >
                      <option value={-1}>Not in file</option>
                      {parsed.headers.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          Col {i + 1}: {h || '(Unnamed)'}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              {effectiveMapping.title < 0 && (
                <p className="mt-3 text-xs font-medium text-[#B91C1C]">
                  Please map the Book Title column above to preview records.
                </p>
              )}
            </div>
          )}

          {/* Audit Summary & Preview Table */}
          {audit && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#E6E1D6] bg-white p-3">
                  <p className="text-xs text-slate-500">Rows Scanned</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-[#0F2342] tabular-nums">
                    {audit.totalRowsScanned}
                  </p>
                </div>
                <div className="rounded-lg border border-[#B8DEC9] bg-[#F2FBF6] p-3">
                  <p className="text-xs text-[#166534]">Unique Titles to Import</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-[#14532D] tabular-nums">
                    {audit.importedUniqueTitles}
                  </p>
                </div>
                <div className="rounded-lg border border-[#D8E5E5] bg-[#F2F8F8] p-3">
                  <p className="text-xs text-[#0D7377]">Copies Merged</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-[#0F2342] tabular-nums">
                    {audit.mergedCopiesIntoExisting}
                  </p>
                </div>
                <div className="rounded-lg border border-[#F3DFC1] bg-[#FDF8F0] p-3">
                  <p className="text-xs text-[#92400E]">Excluded (Placeholders/Dupes)</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-[#78350F] tabular-nums">
                    {audit.skippedPlaceholders + audit.skippedDuplicatesWithoutCopyInfo}
                  </p>
                </div>
              </div>

              {hasDemoRecords && (
                <label className="flex items-center gap-2.5 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#0F2342]">
                  <input
                    type="checkbox"
                    checked={clearDemo}
                    onChange={(e) => setClearDemo(e.target.checked)}
                    className="h-4 w-4 accent-[#0D7377]"
                  />
                  <span>
                    Replace sample demonstration records with this imported school catalogue
                  </span>
                </label>
              )}

              <div className="overflow-hidden rounded-lg border border-[#E6E1D6]">
                <div className="max-h-64 overflow-x-auto overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 border-b border-[#E6E1D6] bg-[#FAF8F4] text-slate-600">
                      <tr>
                        <th className="px-3 py-2 font-medium">Row</th>
                        <th className="px-3 py-2 font-medium">Action</th>
                        <th className="px-3 py-2 font-medium">Book Title</th>
                        <th className="px-3 py-2 font-medium">Author</th>
                        <th className="px-3 py-2 font-medium">Acc. No</th>
                        <th className="px-3 py-2 font-medium">DDC</th>
                        <th className="px-3 py-2 font-medium">Category</th>
                        <th className="px-3 py-2 font-medium text-right">Copies</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4]">
                      {audit.previews.slice(0, 150).map((row) => (
                        <tr
                          key={row.rowIndex}
                          className={
                            row.action === 'SKIP_PLACEHOLDER' || row.action === 'SKIP_DUPLICATE'
                              ? 'bg-slate-50/70 text-slate-400'
                              : 'bg-white text-slate-800'
                          }
                        >
                          <td className="px-3 py-2 font-mono tabular-nums">{row.rowIndex}</td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {row.action === 'IMPORT' && (
                              <span className="font-medium text-[#15803D]">Import</span>
                            )}
                            {row.action === 'MERGE_COPY' && (
                              <span className="font-medium text-[#0D7377]">Add Copy</span>
                            )}
                            {row.action === 'SKIP_PLACEHOLDER' && (
                              <span className="text-[#B45309]" title={row.reason}>
                                Excluded
                              </span>
                            )}
                            {row.action === 'SKIP_DUPLICATE' && (
                              <span className="text-slate-500" title={row.reason}>
                                Duplicate
                              </span>
                            )}
                          </td>
                          <td className="max-w-[200px] truncate px-3 py-2 font-medium">
                            {row.rawTitle}
                          </td>
                          <td className="max-w-[140px] truncate px-3 py-2">
                            {row.author || <span className="text-slate-400">Not available</span>}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums">
                            {row.accessionNumber || <span className="text-slate-400">—</span>}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums">
                            {row.ddc || <span className="text-slate-400">—</span>}
                          </td>
                          <td className="px-3 py-2">
                            {row.action === 'IMPORT' ? (
                              <select
                                value={row.category}
                                onChange={(e) =>
                                  setCategoryOverrides((prev) => ({
                                    ...prev,
                                    [row.rowIndex]: e.target.value as BookCategory,
                                  }))
                                }
                                className="rounded border border-[#DCD6C8] bg-white px-1.5 py-1 text-xs text-slate-800"
                              >
                                {BOOK_CATEGORIES.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span>{row.category}</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.explicitCopies !== null ? row.explicitCopies : 'Unverified'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {audit.previews.length > 150 && (
                  <p className="border-t border-[#E6E1D6] bg-[#FAF8F4] px-3 py-2 text-xs text-slate-500">
                    Showing first 150 of {audit.previews.length} rows. All valid rows will be imported.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E6E1D6] bg-[#FAF8F4] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DCD6C8] bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              !audit ||
              (audit.importedUniqueTitles === 0 && audit.mergedCopiesIntoExisting === 0)
            }
            onClick={handleCommit}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0D7377] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0A5C60] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Check className="h-4 w-4" />
            Import {audit ? audit.importedUniqueTitles : 0} Unique Titles
          </button>
        </div>
      </div>
    </div>
  );
};
