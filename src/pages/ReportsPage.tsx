import React, { useMemo, useState } from 'react';
import { Download, FileDown, Printer } from 'lucide-react';
import { buildPhysicalInspectionPlan } from '../constants/bibliographicResearch';
import { useLibrary } from '../context/LibraryContext';
import { isDuplicatePairPendingVerification } from '../services/duplicateAuditService';
import { BOOK_CATEGORIES, EXCHANGE_STATUSES } from '../types/library';
import {
  downloadTextFile,
  formatBookAccessionNumbers,
  generateCatalogueCsv,
  generateDuplicateVerificationChecklistCsv,
  generatePhysicalInspectionChecklistCsv,
  isBookAwaitingPhysicalCheck,
  isBookIncompleteTitle,
} from '../utils/csvExporter';
import { exportLibraryReportPdf } from '../utils/pdfExporter';

export const ReportsPage: React.FC = () => {
  const { state, hasDemoRecords, isTransactionOverdue, navigateTo, notify } =
    useLibrary();
  const [preparedBy, setPreparedBy] = useState('');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const categoryReport = useMemo(() => {
    const counts = BOOK_CATEGORIES.map((category) => ({
      category,
      titles: state.books.filter((b) => b.category === category).length,
    }));
    const maxTitles = Math.max(1, ...counts.map((c) => c.titles));
    return { counts, maxTitles };
  }, [state.books]);

  const inventoryReport = useMemo(() => {
    const verifiedBooks = state.books.filter((b) => b.copyCountVerified);
    const verifiedIds = new Set(verifiedBooks.map((b) => b.id));
    const verifiedCopies = state.copies.filter((c) => verifiedIds.has(c.bookId));

    const available = verifiedCopies.filter((c) => c.status === 'Available').length;
    const issued = verifiedCopies.filter((c) => c.status === 'Issued').length;
    const repair = verifiedCopies.filter((c) => c.status === 'Missing / Repair').length;
    const total = verifiedCopies.length;

    return {
      verifiedTitleCount: verifiedBooks.length,
      unverifiedTitleCount: state.books.length - verifiedBooks.length,
      total,
      available,
      issued,
      repair,
    };
  }, [state.books, state.copies]);

  const mostBorrowed = useMemo(() => {
    const map = new Map<number, number>();
    state.transactions.forEach((tx) => {
      map.set(tx.bookId, (map.get(tx.bookId) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([bookId, count]) => ({
        book: state.books.find((b) => b.id === bookId),
        bookId,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [state.transactions, state.books]);

  const activeBorrowings = useMemo(
    () => state.transactions.filter((t) => t.status === 'Issued'),
    [state.transactions]
  );

  const overdueBorrowings = useMemo(
    () => activeBorrowings.filter((t) => isTransactionOverdue(t)),
    [activeBorrowings, isTransactionOverdue]
  );

  const newlyAddedBooks = useMemo(() => {
    return [...state.books]
      .sort((a, b) => (a.addedAt < b.addedAt ? 1 : a.addedAt > b.addedAt ? -1 : b.id - a.id))
      .slice(0, 6);
  }, [state.books]);

  const exchangeCounts = useMemo(() => {
    return EXCHANGE_STATUSES.map((status) => ({
      status,
      count: state.exchanges.filter((e) => e.status === status).length,
    }));
  }, [state.exchanges]);

  const auditReport = useMemo(() => {
    const totalSuppliedRows = state.books.reduce(
      (sum, b) => sum + (b.sourceEntriesCount || 1),
      0
    );
    const totalUniqueTitles = state.books.length;
    const totalVolumeRecords = state.books.filter((b) =>
      Boolean(b.setName || b.volumeNumber)
    ).length;
    const totalDuplicateEntries = state.books.reduce(
      (sum, b) => sum + Math.max(0, (b.sourceEntriesCount || 1) - 1),
      0
    );
    const verifiedAuthors = state.books.filter(
      (b) => b.authorVerificationStatus === 'Verified'
    ).length;
    const probableAuthors = state.books.filter(
      (b) => b.authorVerificationStatus === 'Probable'
    ).length;
    const unidentifiedAuthors = totalUniqueTitles - verifiedAuthors - probableAuthors;
    const verifiedDdc = state.books.filter(
      (b) =>
        (b.ddcVerificationStatus === 'Verified' ||
          (!b.ddcVerificationStatus && b.ddc.trim() !== '')) &&
        b.ddc.trim() !== ''
    ).length;
    const needingDdcVerification = totalUniqueTitles - verifiedDdc;
    const incompleteTitles = state.books.filter(isBookIncompleteTitle).length;
    const fullyVerified = state.books.filter(
      (b) =>
        b.verificationStatus === 'Verified' &&
        b.authorVerificationStatus === 'Verified' &&
        b.ddcVerificationStatus === 'Verified' &&
        !isBookIncompleteTitle(b) &&
        !isBookAwaitingPhysicalCheck(b)
    ).length;
    const awaitingPhysicalCheck = state.books.filter(isBookAwaitingPhysicalCheck).length;
    const kannadaTitles = state.books.filter((b) => b.language === 'Kannada').length;
    const setCount = new Set(
      state.books.map((b) => b.setName).filter((s): s is string => Boolean(s))
    ).size;

    const pendingDuplicatePairs = (state.duplicateReviewPairs || []).filter(
      isDuplicatePairPendingVerification
    ).length;
    const removedDuplicateRows = (state.duplicateAuditLogs || []).filter(
      (l) =>
        l.action === 'Consolidated Physical Copy' ||
        l.action === 'Removed Redundant Duplicate'
    ).length;

    return {
      totalSuppliedRows,
      totalUniqueTitles,
      totalVolumeRecords,
      totalDuplicateEntries,
      confirmedCopies: inventoryReport.total,
      verifiedAuthors,
      probableAuthors,
      unidentifiedAuthors,
      verifiedDdc,
      needingDdcVerification,
      incompleteTitles,
      fullyVerified,
      awaitingPhysicalCheck,
      kannadaTitles,
      setCount,
      pendingDuplicatePairs,
      removedDuplicateRows,
    };
  }, [state.books, state.duplicateReviewPairs, state.duplicateAuditLogs, inventoryReport.total]);

  const physicalInspectionRows = useMemo(() => {
    return state.books
      .filter(isBookAwaitingPhysicalCheck)
      .sort((a, b) => {
        if (a.bookNumber !== undefined && b.bookNumber !== undefined) {
          return a.bookNumber - b.bookNumber;
        }
        if (a.bookNumber !== undefined) return -1;
        if (b.bookNumber !== undefined) return 1;
        return a.id - b.id;
      })
      .map((book) => ({
        book,
        plan: buildPhysicalInspectionPlan(book),
      }));
  }, [state.books]);

  const duplicateInspectionPairs = useMemo(() => {
    return (state.duplicateReviewPairs || [])
      .filter(isDuplicatePairPendingVerification)
      .map((pair) => ({
        pair,
        bookA: state.books.find((b) => b.id === pair.primaryBookId),
        bookB: state.books.find((b) => b.id === pair.candidateBookId),
      }))
      .filter(
        (item): item is { pair: typeof item.pair; bookA: NonNullable<typeof item.bookA>; bookB: NonNullable<typeof item.bookB> } =>
          Boolean(item.bookA && item.bookB)
      );
  }, [state.duplicateReviewPairs, state.books]);

  const handleExport = () => {
    if (state.books.length === 0) {
      notify('error', 'No records to export.');
      return;
    }
    const csv = generateCatalogueCsv(state.books, state.copies);
    downloadTextFile('st_dominics_library_report_catalogue.csv', csv);
    notify('success', 'Downloaded catalogue CSV.');
  };

  const handleExportChecklistCsv = () => {
    if (physicalInspectionRows.length === 0) {
      notify('info', 'No books currently require physical inspection.');
      return;
    }
    const csv = generatePhysicalInspectionChecklistCsv(state.books, state.copies);
    downloadTextFile('st_dominics_physical_inspection_checklist.csv', csv);
    notify('success', `Downloaded Physical Inspection Checklist (${physicalInspectionRows.length} items).`);
  };

  const handleExportDuplicateChecklistCsv = () => {
    if (duplicateInspectionPairs.length === 0) {
      notify('info', 'No duplicate pairs are awaiting physical verification.');
      return;
    }
    const csv = generateDuplicateVerificationChecklistCsv(
      state.books,
      state.copies,
      state.duplicateReviewPairs || []
    );
    downloadTextFile('st_dominics_duplicate_verification_checklist.csv', csv);
    notify(
      'success',
      `Downloaded Duplicate Verification Checklist (${duplicateInspectionPairs.length} pairs).`
    );
  };

  const handleExportPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const fileName = await exportLibraryReportPdf(state, {
        preparedBy,
        hasDemoRecords,
        isTransactionOverdue,
      });
      notify('success', `Formatted PDF report downloaded (${fileName}).`);
    } catch {
      notify('error', 'Could not generate PDF report. Please try Print Report instead.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const generatedLabel = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="print-report-root space-y-8 print:space-y-5">
      {/* Print-only Institutional Letterhead */}
      <div className="hidden print:block border-b-2 border-[#0F2342] pb-3">
        <p className="text-[10px] font-semibold tracking-wider text-[#0D7377]">
          ST. DOMINIC&apos;S SCHOOL · BANTWAL, KARNATAKA · DISCOVER. READ. SHARE.
        </p>
        <h2 className="mt-1 font-serif text-xl font-bold text-[#0F2342]">
          Digital Library — Analytics &amp; Inventory Report
        </h2>
        <p className="mt-1 text-[11px] text-slate-600">
          {preparedBy.trim() ? `Prepared by: ${preparedBy.trim()} · ` : ''}
          Generated: {generatedLabel}
          {hasDemoRecords ? ' · Includes demonstration sample records' : ''}
        </p>
      </div>

      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end print:hidden">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#0F2342]">
            Reports &amp; Library Analytics
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Computed directly from currently recorded titles, verified copies, circulation logs, and
            exchange requests.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label
              htmlFor="report-prepared-by"
              className="mb-1 block text-[11px] font-medium text-slate-500"
            >
              Prepared By (for PDF/Print)
            </label>
            <input
              id="report-prepared-by"
              type="text"
              value={preparedBy}
              onChange={(e) => setPreparedBy(e.target.value)}
              placeholder="Librarian name (optional)"
              className="w-44 rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={isExportingPdf}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7377] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0A5C60] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
          >
            <FileDown className="h-4 w-4" />
            {isExportingPdf ? 'Generating PDF...' : 'Export PDF'}
          </button>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3.5 py-2 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-[#0D7377]" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2342] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1B365D] whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            Print Report
          </button>
        </div>
      </div>

      {/* Catalogue Import & Verification Audit (9 Live Metrics) */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 print:rounded-lg print:border-[#CBD5E1] print:p-4 print:break-inside-avoid">
        <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#0F2342] print:text-base">
              Catalogue Import &amp; Verification Report
            </h3>
            <p className="text-xs text-slate-500">
              Audit of supplied shelf records across {auditReport.setCount} multi-volume sets and{' '}
              {auditReport.kannadaTitles} Kannada titles · {auditReport.pendingDuplicatePairs} pairs awaiting manual duplicate review.
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-2">
          <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3.5">
            <dt className="text-xs text-slate-500">Total Catalogue Entries</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-[#0F2342] tabular-nums">
              {auditReport.totalUniqueTitles}
            </dd>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {auditReport.totalSuppliedRows} source rows · {auditReport.totalDuplicateEntries} copy/repeat entries consolidated ({auditReport.removedDuplicateRows} logged merges)
            </p>
          </div>
          <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3.5">
            <dt className="text-xs text-slate-500">Verified / Probable Authors</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-[#0D7377] tabular-nums">
              {auditReport.verifiedAuthors} / {auditReport.probableAuthors}
            </dd>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {auditReport.unidentifiedAuthors} unidentified / requiring physical check
            </p>
          </div>
          <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3.5">
            <dt className="text-xs text-slate-500">Verified DDC Numbers</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-[#0F2342] tabular-nums">
              {auditReport.verifiedDdc}
            </dd>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {auditReport.needingDdcVerification} requiring DDC verification
            </p>
          </div>
          <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3.5">
            <dt className="text-xs text-slate-500">Fully Verified Records</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-[#15803D] tabular-nums">
              {auditReport.fullyVerified}
            </dd>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Title, author, DDC, &amp; imprint confirmed
            </p>
          </div>
          <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3.5">
            <dt className="text-xs text-slate-500">Incomplete Titles Flagged</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-[#B91C1C] tabular-nums">
              {auditReport.incompleteTitles}
            </dd>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Truncated or unreadable register titles preserved
            </p>
          </div>
          <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3.5">
            <dt className="text-xs text-slate-500">Awaiting Physical Inspection</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-[#B45309] tabular-nums">
              {auditReport.awaitingPhysicalCheck}
            </dd>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {inventoryReport.unverifiedTitleCount} copy-status unverified · {auditReport.confirmedCopies} copies confirmed
            </p>
          </div>
          <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3.5">
            <dt className="text-xs text-slate-500">Multi-Volume Set Records</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-[#0F2342] tabular-nums">
              {auditReport.totalVolumeRecords}
            </dd>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Across {auditReport.setCount} encyclopedia / multi-volume sets
            </p>
          </div>
          <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3.5">
            <dt className="text-xs text-slate-500">Kannada Language Titles</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-[#0F2342] tabular-nums">
              {auditReport.kannadaTitles}
            </dd>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Preserved in Kannada Unicode script
            </p>
          </div>
          <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3.5">
            <dt className="text-xs text-slate-500">Physical Copies Confirmed</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-[#0D7377] tabular-nums">
              {auditReport.confirmedCopies}
            </dd>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Explicitly shelf-checked physical copies
            </p>
          </div>
        </dl>
      </section>

      {/* Row 1: Books by Category + Available vs Issued Copies */}
      <div className="grid gap-6 lg:grid-cols-2 print:grid-cols-2 print:gap-4">
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 print:rounded-lg print:border-[#CBD5E1] print:p-4 print:break-inside-avoid">
          <h3 className="font-serif text-lg font-bold text-[#0F2342] print:text-base">
            Unique Titles by Category
          </h3>
          <p className="mb-5 text-xs text-slate-500 print:mb-3">
            Distribution across the 8 library categories ({state.books.length} titles total)
          </p>

          <div className="space-y-3 print:space-y-2">
            {categoryReport.counts.map((row) => {
              const pct = Math.round((row.titles / categoryReport.maxTitles) * 100);
              return (
                <div key={row.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{row.category}</span>
                    <span className="font-mono font-semibold text-[#0F2342] tabular-nums">
                      {row.titles}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F1EDE4] print:rounded-sm print:border print:border-[#E2DDD2]">
                    <div
                      className="h-full rounded-full bg-[#0D7377] transition-all duration-300 print:rounded-none"
                      style={{ width: `${row.titles === 0 ? 0 : Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 flex flex-col justify-between print:rounded-lg print:border-[#CBD5E1] print:p-4 print:break-inside-avoid">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#0F2342]">
              Available vs Issued Copies (Verified Inventory)
            </h3>
            <p className="mb-5 text-xs text-slate-500">
              Based strictly on {inventoryReport.verifiedTitleCount} titles with verified physical
              counts ({inventoryReport.unverifiedTitleCount} titles pending copy verification)
            </p>

            {inventoryReport.total === 0 ? (
              <div className="rounded-lg border border-dashed border-[#DCD6C8] bg-[#FAF8F4] p-6 text-center text-xs text-slate-500">
                No verified physical copies recorded yet.
              </div>
            ) : (
              <div className="space-y-5 print:space-y-3">
                {/* Stacked Ratio Bar */}
                <div className="h-6 w-full overflow-hidden rounded-lg bg-[#F1EDE4] flex print:h-5 print:rounded-sm print:border print:border-[#CBD5E1]">
                  <div
                    className="h-full bg-[#0D7377]"
                    style={{
                      width: `${(inventoryReport.available / inventoryReport.total) * 100}%`,
                    }}
                    title={`Available: ${inventoryReport.available}`}
                  />
                  <div
                    className="h-full bg-[#0F2342]"
                    style={{
                      width: `${(inventoryReport.issued / inventoryReport.total) * 100}%`,
                    }}
                    title={`Issued: ${inventoryReport.issued}`}
                  />
                  {inventoryReport.repair > 0 && (
                    <div
                      className="h-full bg-[#B45309]"
                      style={{
                        width: `${(inventoryReport.repair / inventoryReport.total) * 100}%`,
                      }}
                      title={`Missing / Repair: ${inventoryReport.repair}`}
                    />
                  )}
                </div>

                {/* Explicit Legend for Paper & Accessibility */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#0D7377]" />
                    Available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#0F2342]" />
                    Currently Issued
                  </span>
                  {inventoryReport.repair > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#B45309]" />
                      Missing / Repair
                    </span>
                  )}
                </div>

                <dl className="grid grid-cols-3 gap-4 border-t border-[#EFECE4] pt-4">
                  <div>
                    <dt className="text-xs text-slate-500">Available</dt>
                    <dd className="mt-1 font-mono text-2xl font-semibold text-[#0D7377] tabular-nums">
                      {inventoryReport.available}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Currently Issued</dt>
                    <dd className="mt-1 font-mono text-2xl font-semibold text-[#0F2342] tabular-nums">
                      {inventoryReport.issued}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Total Verified</dt>
                    <dd className="mt-1 font-mono text-2xl font-semibold text-slate-700 tabular-nums">
                      {inventoryReport.total}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>

          {/* Exchange Requests Summary */}
          <div className="mt-6 border-t border-[#EFECE4] pt-5">
            <h4 className="text-xs font-semibold text-[#0F2342]">
              Exchange &amp; Donation Requests Breakdown
            </h4>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {exchangeCounts.map((item) => (
                <div
                  key={item.status}
                  className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] px-3 py-2"
                >
                  <p className="text-[11px] text-slate-500">{item.status}</p>
                  <p className="font-mono text-lg font-semibold text-[#0F2342] tabular-nums">
                    {item.count}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Most Frequently Borrowed + Newly Added */}
      <div className="grid gap-6 lg:grid-cols-2 print:grid-cols-2 print:gap-4">
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 print:rounded-lg print:border-[#CBD5E1] print:p-4 print:break-inside-avoid">
          <h3 className="mb-4 font-serif text-lg font-bold text-[#0F2342] print:mb-2 print:text-base">
            Most Frequently Borrowed Books
          </h3>
          {mostBorrowed.length === 0 ? (
            <p className="text-xs text-slate-500">No circulation transactions recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#EFECE4]">
              {mostBorrowed.map((item, idx) => (
                <div key={item.bookId} className="flex items-center justify-between py-2.5 text-xs print:py-1.5">
                  <div className="min-w-0 pr-3">
                    <button
                      type="button"
                      onClick={() => navigateTo('book-details', { bookId: item.bookId })}
                      className="truncate font-semibold text-[#0F2342] hover:text-[#0D7377] text-left print:whitespace-normal print:overflow-visible"
                    >
                      {idx + 1}. {item.book?.title || `Book #${item.bookId}`}
                    </button>
                    <p className="text-[11px] text-slate-500">
                      {item.book?.category || 'Uncategorized'}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-[#0D7377] tabular-nums shrink-0">
                    {item.count} {item.count === 1 ? 'loan' : 'loans'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 print:rounded-lg print:border-[#CBD5E1] print:p-4 print:break-inside-avoid">
          <h3 className="mb-4 font-serif text-lg font-bold text-[#0F2342] print:mb-2 print:text-base">
            Newly Added Titles
          </h3>
          {newlyAddedBooks.length === 0 ? (
            <p className="text-xs text-slate-500">No titles added yet.</p>
          ) : (
            <div className="divide-y divide-[#EFECE4]">
              {newlyAddedBooks.map((book) => (
                <div key={book.id} className="flex items-center justify-between py-2.5 text-xs print:py-1.5">
                  <div className="min-w-0 pr-3">
                    <button
                      type="button"
                      onClick={() => navigateTo('book-details', { bookId: book.id })}
                      className="truncate font-semibold text-[#0F2342] hover:text-[#0D7377] text-left print:whitespace-normal print:overflow-visible"
                    >
                      {book.title}
                    </button>
                    <p className="text-[11px] text-slate-500">{book.category}</p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                    {book.addedAt}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Active & Overdue Borrowings */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 space-y-4 print:rounded-lg print:border-[#CBD5E1] print:p-4 print:break-inside-avoid">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#0F2342] print:text-base">
              Current Borrowings &amp; Overdue Books
            </h3>
            <p className="text-xs text-slate-500">
              {activeBorrowings.length} active loans · {overdueBorrowings.length} overdue
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('issue-return')}
            className="text-xs font-medium text-[#0D7377] hover:underline self-start print:hidden"
          >
            Manage returns in Issue &amp; Return →
          </button>
        </div>

        {activeBorrowings.length === 0 ? (
          <p className="text-xs text-slate-500">No books are currently checked out.</p>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Book Title</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Issue Date</th>
                  <th className="px-3 py-2">Due Date</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {activeBorrowings.map((tx) => {
                  const book = state.books.find((b) => b.id === tx.bookId);
                  const student = state.students.find((s) => s.id === tx.studentId);
                  const overdue = isTransactionOverdue(tx);
                  return (
                    <tr key={tx.id}>
                      <td className="px-3 py-2.5 font-medium text-[#0F2342]">
                        {book?.title || `Book #${tx.bookId}`}
                      </td>
                      <td className="px-3 py-2.5">
                        {student?.name || tx.studentId} ({student?.grade || ''})
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">{tx.issueDate}</td>
                      <td
                        className={`px-3 py-2.5 font-mono tabular-nums ${
                          overdue ? 'font-semibold text-[#B91C1C]' : ''
                        }`}
                      >
                        {tx.dueDate}
                      </td>
                      <td
                        className={`px-3 py-2.5 font-semibold ${
                          overdue ? 'text-[#B91C1C]' : 'text-[#B45309]'
                        }`}
                      >
                        {overdue ? 'Overdue' : 'Issued'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Row 4A: Duplicate Pairs — Awaiting Physical Verification Checklist */}
      <section className="rounded-xl border border-[#EBD5A7] bg-white p-6 space-y-4 print:rounded-lg print:border-[#CBD5E1] print:p-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#0F2342] print:text-base">
              Duplicate Pairs — Awaiting Physical Verification Checklist
            </h3>
            <p className="text-xs text-slate-600">
              {duplicateInspectionPairs.length} flagged pair{duplicateInspectionPairs.length === 1 ? '' : 's'} kept completely intact until physical shelf inspection and librarian approval.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleExportDuplicateChecklistCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#0D7377]" />
              Export Duplicate Checklist CSV ({duplicateInspectionPairs.length})
            </button>
            <button
              type="button"
              onClick={() =>
                navigateTo('catalogue', {
                  search: '',
                  verificationFilter: 'Potential Duplicate – Manual Review',
                })
              }
              className="text-xs font-medium text-[#0D7377] hover:underline whitespace-nowrap"
            >
              Open Duplicate Review Desk →
            </button>
          </div>
        </div>

        {duplicateInspectionPairs.length === 0 ? (
          <p className="text-xs text-slate-500">
            No duplicate pairs are currently awaiting physical verification.
          </p>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-left text-xs print:text-[10px]">
              <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap">Pair / Status</th>
                  <th className="px-3 py-2">Record A (Book No. / Accession)</th>
                  <th className="px-3 py-2">Record B (Book No. / Accession)</th>
                  <th className="px-3 py-2">Physical Shelf Check Needed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {duplicateInspectionPairs.map(({ pair, bookA, bookB }, idx) => (
                  <tr key={pair.id} className="align-top print:break-inside-avoid">
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="font-mono font-semibold text-[#0F2342] block">
                        Pair #{idx + 1} ({pair.id})
                      </span>
                      <span className="mt-1 inline-block rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                        {pair.status === 'Pending' ? 'Awaiting Physical Verification' : pair.status}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-slate-500">
                        {pair.matchType}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => navigateTo('book-details', { bookId: bookA.id })}
                        className="text-left font-medium text-[#0F2342] hover:text-[#0D7377] hover:underline print:no-underline"
                      >
                        {bookA.title}
                      </button>
                      <span className="mt-0.5 block font-mono text-[11px] text-slate-600">
                        {bookA.bookNumber !== undefined ? `Book No. ${bookA.bookNumber} · ` : ''}ID #{bookA.id} · Acc: {formatBookAccessionNumbers(bookA.id, state.copies)}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-slate-500">
                        {bookA.author || 'Author to be confirmed'} · ISBN: {bookA.isbn || 'Not recorded'} · {bookA.sourceSection || 'Main Register'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => navigateTo('book-details', { bookId: bookB.id })}
                        className="text-left font-medium text-[#0F2342] hover:text-[#0D7377] hover:underline print:no-underline"
                      >
                        {bookB.title}
                      </button>
                      <span className="mt-0.5 block font-mono text-[11px] text-slate-600">
                        {bookB.bookNumber !== undefined ? `Book No. ${bookB.bookNumber} · ` : ''}ID #{bookB.id} · Acc: {formatBookAccessionNumbers(bookB.id, state.copies)}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-slate-500">
                        {bookB.author || 'Author to be confirmed'} · ISBN: {bookB.isbn || 'Not recorded'} · {bookB.sourceSection || 'Main Register'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 leading-relaxed">
                      {pair.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Row 4B: Printable Physical Book Inspection Checklist */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 space-y-4 print:rounded-lg print:border-[#CBD5E1] print:p-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#0F2342] print:text-base">
              Physical Book Inspection Checklist
            </h3>
            <p className="text-xs text-slate-500">
              {physicalInspectionRows.length} titles awaiting physical shelf inspection — inspect the Cover Page, Title Page, or Copyright Page (or shelf/accession check) for each item below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleExportChecklistCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#0D7377]" />
              Export Checklist CSV ({physicalInspectionRows.length})
            </button>
            <button
              type="button"
              onClick={() =>
                navigateTo('catalogue', {
                  search: '',
                  verificationFilter: 'Needs physical book check',
                })
              }
              className="text-xs font-medium text-[#0D7377] hover:underline whitespace-nowrap"
            >
              Filter in Catalogue →
            </button>
          </div>
        </div>

        {physicalInspectionRows.length === 0 ? (
          <p className="text-xs text-slate-500">
            All catalogue entries have completed physical book inspection.
          </p>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-left text-xs print:text-[10px]">
              <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap">Book No. / ID</th>
                  <th className="px-3 py-2 whitespace-nowrap">Accession No.</th>
                  <th className="px-3 py-2">Existing / Recovered Title</th>
                  <th className="px-3 py-2">Current Author / DDC</th>
                  <th className="px-3 py-2">Missing Info</th>
                  <th className="px-3 py-2">What Needs Checking</th>
                  <th className="px-3 py-2">Required Pages / Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {physicalInspectionRows.map(({ book, plan }) => (
                  <tr key={book.id} className="align-top print:break-inside-avoid">
                    <td className="px-3 py-2 font-mono font-semibold text-[#0F2342] whitespace-nowrap tabular-nums">
                      {book.bookNumber !== undefined ? `No. ${book.bookNumber}` : `#${book.id}`}
                      {book.bookNumber !== undefined && (
                        <span className="block text-[10px] font-normal text-slate-400">
                          ID #{book.id}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                      {formatBookAccessionNumbers(book.id, state.copies)}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => navigateTo('book-details', { bookId: book.id })}
                        className="text-left font-medium text-[#0F2342] hover:text-[#0D7377] hover:underline print:no-underline"
                      >
                        {book.title}
                      </button>
                      {book.originalRegisterTitle && book.originalRegisterTitle !== book.title && (
                        <span className="mt-0.5 block text-[11px] text-slate-500">
                          Register: &ldquo;{book.originalRegisterTitle}&rdquo;
                        </span>
                      )}
                      {book.sourceSection && (
                        <span className="mt-0.5 block text-[10px] text-slate-400">
                          {book.sourceSection}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      <span className="block">{book.author || 'Author to be confirmed'}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        DDC: {book.ddc || 'Blank'}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-medium text-[#B45309]">{plan.missingInfo}</td>
                    <td className="px-3 py-2 text-slate-600 leading-relaxed">
                      {plan.exactCheckRequired}
                    </td>
                    <td className="px-3 py-2 font-medium text-[#0F2342] whitespace-nowrap">
                      {plan.requiredPages}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Print-only Librarian & Principal Sign-Off */}
      <div className="hidden print:grid grid-cols-2 gap-12 pt-10 text-xs text-slate-600">
        <div className="border-t border-slate-400 pt-2">
          Librarian Signature &amp; Date
        </div>
        <div className="border-t border-slate-400 pt-2">
          Principal / School Seal
        </div>
      </div>
    </div>
  );
};
