import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  FileSpreadsheet,
  Info,
  Search,
  Users,
} from 'lucide-react';
import { BookCoverPlaceholder } from '../components/BookCoverPlaceholder';
import { CsvImportModal } from '../components/CsvImportModal';
import { useLibrary } from '../context/LibraryContext';
import { isDuplicatePairPendingVerification } from '../services/duplicateAuditService';
import { BOOK_CATEGORIES } from '../types/library';
import { isBookAwaitingPhysicalCheck, isBookIncompleteTitle } from '../utils/csvExporter';
import { normalizeTitleKey } from '../utils/csvImporter';

export const DashboardPage: React.FC = () => {
  const {
    state,
    hasDemoRecords,
    navigateTo,
    getBookAvailability,
    isTransactionOverdue,
    setCatalogueSearch,
  } = useLibrary();

  const [quickQuery, setQuickQuery] = useState('');
  const [importOpen, setImportOpen] = useState(false);

  const metrics = useMemo(() => {
    const totalCatalogueRecords = state.books.length;
    const totalUniqueTitles = new Set(
      state.books.map((b) => normalizeTitleKey(b.title))
    ).size;
    const totalSuppliedRows = state.books.reduce(
      (sum, b) => sum + (b.sourceEntriesCount || 1),
      0
    );
    const setCount = new Set(
      state.books.map((b) => b.setName).filter((s): s is string => Boolean(s))
    ).size;
    const kannadaCount = state.books.filter((b) => b.language === 'Kannada').length;

    const verifiedAuthorsCount = state.books.filter(
      (b) => b.authorVerificationStatus === 'Verified'
    ).length;
    const probableAuthorsCount = state.books.filter(
      (b) => b.authorVerificationStatus === 'Probable'
    ).length;
    const unidentifiedAuthorsCount = state.books.filter(
      (b) =>
        b.authorVerificationStatus === 'Unidentified' ||
        b.authorVerificationStatus === 'Needs physical book check' ||
        (!b.authorVerificationStatus &&
          (!b.author.trim() || b.author === 'Author to be confirmed'))
    ).length;

    const verifiedDdcCount = state.books.filter(
      (b) =>
        (b.ddcVerificationStatus === 'Verified' ||
          (!b.ddcVerificationStatus && b.ddc.trim() !== '')) &&
        b.ddc.trim() !== ''
    ).length;
    const needingDdcVerificationCount = totalCatalogueRecords - verifiedDdcCount;
    const ddcCorrectedCount = state.books.filter((b) => Boolean(b.previousDdc)).length;

    const incompleteTitlesCount = state.books.filter(isBookIncompleteTitle).length;
    const completeTitlesCount = totalCatalogueRecords - incompleteTitlesCount;

    const awaitingPhysicalInspectionCount = state.books.filter(
      isBookAwaitingPhysicalCheck
    ).length;

    const fullyVerifiedCount = state.books.filter(
      (b) =>
        b.verificationStatus === 'Verified' &&
        b.authorVerificationStatus === 'Verified' &&
        b.ddcVerificationStatus === 'Verified' &&
        !isBookIncompleteTitle(b) &&
        !isBookAwaitingPhysicalCheck(b)
    ).length;

    const verifiedTitles = state.books.filter((b) => b.copyCountVerified);
    const verifiedBookIds = new Set(verifiedTitles.map((b) => b.id));
    const verifiedCopies = state.copies.filter((c) => verifiedBookIds.has(c.bookId));

    const totalPhysicalCopies = verifiedCopies.length;
    const availableCopies = verifiedCopies.filter((c) => c.status === 'Available').length;
    const issuedCopies = verifiedCopies.filter((c) => c.status === 'Issued').length;

    const activeTransactions = state.transactions.filter((t) => t.status === 'Issued');
    const overdueCount = activeTransactions.filter((t) => isTransactionOverdue(t)).length;
    const pendingDuplicatePairsCount = (state.duplicateReviewPairs || []).filter(
      isDuplicatePairPendingVerification
    ).length;
    const removedDuplicateEntriesCount = (state.duplicateAuditLogs || []).filter(
      (l) =>
        l.action === 'Consolidated Physical Copy' ||
        l.action === 'Removed Redundant Duplicate'
    ).length;

    return {
      totalCatalogueRecords,
      totalUniqueTitles,
      totalSuppliedRows,
      setCount,
      kannadaCount,
      verifiedAuthorsCount,
      probableAuthorsCount,
      unidentifiedAuthorsCount,
      verifiedDdcCount,
      needingDdcVerificationCount,
      ddcCorrectedCount,
      incompleteTitlesCount,
      completeTitlesCount,
      fullyVerifiedCount,
      awaitingPhysicalInspectionCount,
      verifiedTitlesCount: verifiedTitles.length,
      unverifiedCopyTitlesCount: totalCatalogueRecords - verifiedTitles.length,
      totalPhysicalCopies,
      availableCopies,
      issuedCopies,
      registeredMembers: state.students.length,
      pendingReturns: activeTransactions.length,
      overdueCount,
      pendingDuplicatePairsCount,
      removedDuplicateEntriesCount,
    };
  }, [
    state.books,
    state.copies,
    state.students.length,
    state.transactions,
    state.duplicateReviewPairs,
    state.duplicateAuditLogs,
    isTransactionOverdue,
  ]);

  const recentBooks = useMemo(() => {
    return [...state.books]
      .sort((a, b) => (a.addedAt < b.addedAt ? 1 : a.addedAt > b.addedAt ? -1 : b.id - a.id))
      .slice(0, 5);
  }, [state.books]);

  const categoryCounts = useMemo(() => {
    return BOOK_CATEGORIES.map((category) => ({
      category,
      count: state.books.filter((b) => b.category === category).length,
    }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [state.books]);

  const ddcCounts = useMemo(() => {
    const map = new Map<string, number>();
    state.books.forEach((book) => {
      const key = book.ddc.trim() || 'DDC to be confirmed';
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([ddc, count]) => ({ ddc, count }))
      .sort((a, b) => {
        if (a.ddc === 'DDC to be confirmed') return 1;
        if (b.ddc === 'DDC to be confirmed') return -1;
        return b.count - a.count || a.ddc.localeCompare(b.ddc);
      })
      .slice(0, 12);
  }, [state.books]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setCatalogueSearch(quickQuery);
    navigateTo('catalogue', { search: quickQuery, verificationFilter: 'All' });
  };

  return (
    <div className="space-y-8">
      {/* Institutional Hero & Digitization Notice */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-medium tracking-wide text-[#0D7377]">
              St. Dominic&apos;s School · Bantwal, Karnataka · Discover. Read. Share.
            </p>
            <h2 className="font-serif text-2xl font-bold text-[#0F2342] sm:text-3xl">
              St. Dominic&apos;s Digital Library
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Library digitization is in progress. All {metrics.totalCatalogueRecords} current
              catalogue records have been audited for authorship, DDC classification, edition
              metadata, duplicate safety, and physical inspection needs (~5,000 total print volumes in the school
              collection).
            </p>
          </div>

          <form onSubmit={handleQuickSearch} className="w-full max-w-md space-y-2.5">
            <label htmlFor="home-quick-search" className="block text-xs font-medium text-slate-600">
              Quick Catalogue Search
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="home-quick-search"
                  type="search"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Title, Kannada title, author, ISBN, DDC..."
                  className="w-full rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] py-2.5 pl-9 pr-3 text-sm text-[#102036] focus:border-[#0D7377] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#0D7377] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0A5C60] whitespace-nowrap shrink-0"
              >
                Search
              </button>
            </div>
          </form>
        </div>

        {/* Honest Demonstration Dataset Banner (only shown if demo records exist) */}
        {hasDemoRecords && (
          <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-lg border border-[#D8E5E5] bg-[#F2F8F8] px-4 py-3 text-xs text-[#102036] sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" />
              <p className="leading-relaxed">
                <strong>Demonstration Records Present:</strong> Additional sample records are
                included alongside the school catalogue. Use CSV Import or Admin Controls to manage
                verified records.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2342] px-3 py-1.5 font-medium text-white hover:bg-[#1B365D] whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Import Catalogue CSV
            </button>
          </div>
        )}
      </section>

      {/* Primary Bibliographic & Verification Audit Grid (10 Dynamic Phase 6 Metrics) */}
      <section aria-label="Bibliographic research and verification metrics" className="space-y-3">
        <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-end">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#0F2342]">
              Catalogue Research &amp; Verification Overview
            </h3>
            <p className="text-xs text-slate-500">
              Click any metric card to inspect the corresponding records in the catalogue.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span>
              {metrics.totalSuppliedRows} source entries · {metrics.setCount} sets ·{' '}
              {metrics.kannadaCount} Kannada titles
            </span>
            {metrics.pendingDuplicatePairsCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  navigateTo('catalogue', {
                    search: '',
                    verificationFilter: 'Potential Duplicate – Manual Review',
                  })
                }
                className="font-semibold text-[#B45309] hover:underline"
              >
                {metrics.pendingDuplicatePairsCount} potential duplicate pairs for review →
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {/* 1. Total Catalogue Entries */}
          <button
            type="button"
            onClick={() => navigateTo('catalogue', { search: '', verificationFilter: 'All' })}
            className="rounded-xl border border-[#E6E1D6] bg-white p-5 text-left transition-colors hover:border-[#0D7377]"
          >
            <p className="text-xs font-medium text-slate-500">Total Catalogue Entries</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-[#0F2342] tabular-nums">
              {metrics.totalCatalogueRecords}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              All {metrics.totalSuppliedRows} shelf &amp; register entries tracked
            </p>
          </button>

          {/* 2. Distinct Book Titles */}
          <button
            type="button"
            onClick={() => navigateTo('catalogue', { search: '', verificationFilter: 'Repeated / Multi-entry' })}
            className="rounded-xl border border-[#E6E1D6] bg-white p-5 text-left transition-colors hover:border-[#0D7377]"
          >
            <p className="text-xs font-medium text-slate-500">Distinct Book Titles</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-[#0F2342] tabular-nums">
              {metrics.totalUniqueTitles}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Unique normalized titles (duplicates preserved)
            </p>
          </button>

          {/* 3. Verified Authors */}
          <button
            type="button"
            onClick={() => navigateTo('catalogue', { search: '', verificationFilter: 'Verified Author' })}
            className="rounded-xl border border-[#E6E1D6] bg-white p-5 text-left transition-colors hover:border-[#0D7377]"
          >
            <p className="text-xs font-medium text-slate-500">Verified Authors</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-[#15803D] tabular-nums">
              {metrics.verifiedAuthorsCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Confirmed via ISBN, WorldCat, or Open Library
            </p>
          </button>

          {/* 4. Probable Author Information */}
          <button
            type="button"
            onClick={() => navigateTo('catalogue', { search: '', verificationFilter: 'Probable Author' })}
            className="rounded-xl border border-[#E6E1D6] bg-white p-5 text-left transition-colors hover:border-[#0D7377]"
          >
            <p className="text-xs font-medium text-slate-500">Probable Author Info</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-[#0D7377] tabular-nums">
              {metrics.probableAuthorsCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Series / editorial authority pending cover check
            </p>
          </button>

          {/* 5. Unidentified Authors */}
          <button
            type="button"
            onClick={() => navigateTo('catalogue', { search: '', verificationFilter: 'Unidentified Author' })}
            className="rounded-xl border border-[#E6E1D6] bg-white p-5 text-left transition-colors hover:border-[#0D7377]"
          >
            <p className="text-xs font-medium text-slate-500">Unidentified Authors</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-[#B45309] tabular-nums">
              {metrics.unidentifiedAuthorsCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Generic / Kannada / unindexed titles needing cover check
            </p>
          </button>

          {/* 6. Verified DDC Numbers */}
          <button
            type="button"
            onClick={() => navigateTo('catalogue', { search: '', verificationFilter: 'DDC Verified' })}
            className="rounded-xl border border-[#E6E1D6] bg-white p-5 text-left transition-colors hover:border-[#0D7377]"
          >
            <p className="text-xs font-medium text-slate-500">Verified DDC Numbers</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-[#0D7377] tabular-nums">
              {metrics.verifiedDdcCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              {metrics.ddcCorrectedCount} DDC corrections applied &amp; logged
            </p>
          </button>

          {/* 7. Requiring DDC Verification */}
          <button
            type="button"
            onClick={() => navigateTo('catalogue', { search: '', verificationFilter: 'DDC Verification Needed' })}
            className="rounded-xl border border-[#E6E1D6] bg-white p-5 text-left transition-colors hover:border-[#0D7377]"
          >
            <p className="text-xs font-medium text-slate-500">DDC Verification Needed</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-[#B45309] tabular-nums">
              {metrics.needingDdcVerificationCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Blank DDC or discrepancy flagged for review
            </p>
          </button>

          {/* 8. Incomplete Titles */}
          <button
            type="button"
            onClick={() => navigateTo('catalogue', { search: '', verificationFilter: 'Incomplete Title' })}
            className="rounded-xl border border-[#E6E1D6] bg-white p-5 text-left transition-colors hover:border-[#0D7377]"
          >
            <p className="text-xs font-medium text-slate-500">Incomplete Titles</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-[#B91C1C] tabular-nums">
              {metrics.incompleteTitlesCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              {metrics.completeTitlesCount} complete titles verified
            </p>
          </button>

          {/* 9. Fully Verified Records */}
          <button
            type="button"
            onClick={() => navigateTo('catalogue', { search: '', verificationFilter: 'Verified' })}
            className="rounded-xl border border-[#E6E1D6] bg-white p-5 text-left transition-colors hover:border-[#0D7377]"
          >
            <p className="text-xs font-medium text-slate-500">Fully Verified Records</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-[#15803D] tabular-nums">
              {metrics.fullyVerifiedCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Title, author, DDC, &amp; imprint all confirmed
            </p>
          </button>

          {/* 10. Awaiting Physical Inspection */}
          <button
            type="button"
            onClick={() => navigateTo('catalogue', { search: '', verificationFilter: 'Needs physical book check' })}
            className="rounded-xl border border-[#E6E1D6] bg-white p-5 text-left transition-colors hover:border-[#0D7377]"
          >
            <p className="text-xs font-medium text-slate-500">Awaiting Physical Inspection</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-[#B45309] tabular-nums">
              {metrics.awaitingPhysicalInspectionCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Require cover/imprint check ({metrics.unverifiedCopyTitlesCount} copy-count unverified)
            </p>
          </button>
        </div>
      </section>

      {/* Circulation & Membership Snapshot */}
      <section aria-label="Circulation and membership summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E6E1D6] bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Confirmed Physical Copies</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#0D7377] tabular-nums">
              {metrics.totalPhysicalCopies}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.availableCopies} available · {metrics.verifiedTitlesCount} titles shelf-verified
            </p>
          </div>

          <div className="rounded-xl border border-[#E6E1D6] bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Currently Issued Copies</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#0F2342] tabular-nums">
              {metrics.issuedCopies}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Checked out to registered student members
            </p>
          </div>

          <div className="rounded-xl border border-[#E6E1D6] bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Registered Members</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#0F2342] tabular-nums">
              {metrics.registeredMembers}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {state.students.some((s) => s.isDemo)
                ? 'Includes demonstration student records'
                : 'Active school library members'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E6E1D6] bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Pending Returns</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#0F2342] tabular-nums">
              {metrics.pendingReturns}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {metrics.overdueCount > 0 ? (
                <span className="font-medium text-[#B91C1C]">
                  {metrics.overdueCount} overdue return{metrics.overdueCount > 1 ? 's' : ''}
                </span>
              ) : (
                <span>All active loans within due date</span>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Quick Action Bar */}
      <section className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => navigateTo('catalogue')}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F2342] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1B365D] whitespace-nowrap"
        >
          <BookOpen className="h-4 w-4" />
          Browse Book Catalogue
        </button>
        <button
          type="button"
          onClick={() => navigateTo('issue-return')}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0D7377] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0A5C60] whitespace-nowrap"
        >
          <BookMarked className="h-4 w-4" />
          Issue or Return Book
        </button>
        <button
          type="button"
          onClick={() => navigateTo('students')}
          className="inline-flex items-center gap-2 rounded-lg border border-[#DCD6C8] bg-white px-4 py-2.5 text-sm font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
        >
          <Users className="h-4 w-4" />
          Manage Members
        </button>
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#DCD6C8] bg-white px-4 py-2.5 text-sm font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Import Catalogue CSV
        </button>
      </section>

      {/* Two-Column Split: Recently Added Books & Popular Categories + Recent Activities */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recently Added Books */}
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h3 className="font-serif text-lg font-bold text-[#0F2342]">
              Recently Added Books
            </h3>
            <button
              type="button"
              onClick={() => navigateTo('catalogue')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0D7377] hover:underline whitespace-nowrap"
            >
              View full catalogue
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentBooks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#DCD6C8] bg-[#FAF8F4] p-8 text-center">
              <p className="text-sm font-medium text-[#0F2342]">
                No book records in the catalogue yet.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Import your converted CSV or add books manually from the Admin Dashboard.
              </p>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="mt-4 rounded-lg bg-[#0D7377] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A5C60]"
              >
                Import CSV Records
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#EFECE4]">
              {recentBooks.map((book) => {
                const avail = getBookAvailability(book.id);
                return (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => navigateTo('book-details', { bookId: book.id })}
                    className="flex w-full items-center gap-4 py-3 text-left transition-colors hover:bg-[#FAF8F4] px-2 -mx-2 rounded-lg"
                  >
                    <BookCoverPlaceholder
                      title={book.title}
                      category={book.category}
                      ddc={book.ddc}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#0F2342]">
                        {book.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {book.author || 'Author to be confirmed'}
                        {book.coAuthors ? ` & ${book.coAuthors}` : ''} · {book.category} · Book #
                        {book.id}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p
                        className={`text-xs font-medium ${
                          avail.statusLabel === 'Available'
                            ? 'text-[#15803D]'
                            : avail.statusLabel === 'Availability not verified'
                            ? 'text-[#B45309]'
                            : 'text-slate-600'
                        }`}
                      >
                        {avail.statusLabel}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                        {book.verificationStatus}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Categories + Activity Log */}
        <div className="space-y-6">
          <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
            <h3 className="mb-4 font-serif text-lg font-bold text-[#0F2342]">
              Collection by Category
            </h3>
            {categoryCounts.length === 0 ? (
              <p className="text-xs text-slate-500">
                Categories will populate once books are imported or added.
              </p>
            ) : (
              <div className="divide-y divide-[#EFECE4]">
                {categoryCounts.map((item) => (
                  <button
                    key={item.category}
                    type="button"
                    onClick={() =>
                      navigateTo('catalogue', {
                        search: item.category,
                        verificationFilter: 'All',
                      })
                    }
                    className="flex w-full items-center justify-between py-2.5 text-left text-sm hover:text-[#0D7377]"
                  >
                    <span className="truncate pr-2 text-slate-700">{item.category}</span>
                    <span className="font-mono text-xs font-semibold text-[#0F2342] tabular-nums">
                      {item.count} {item.count === 1 ? 'record' : 'records'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
            <h3 className="mb-1 font-serif text-lg font-bold text-[#0F2342]">
              Books by DDC Number
            </h3>
            <p className="mb-3 text-[11px] text-slate-500">
              Top DDC classifications (including decimal classes)
            </p>
            {ddcCounts.length === 0 ? (
              <p className="text-xs text-slate-500">No DDC records available.</p>
            ) : (
              <div className="divide-y divide-[#EFECE4]">
                {ddcCounts.map((item) => (
                  <button
                    key={item.ddc}
                    type="button"
                    onClick={() =>
                      navigateTo('catalogue', {
                        search: item.ddc === 'DDC to be confirmed' ? '' : item.ddc,
                        verificationFilter:
                          item.ddc === 'DDC to be confirmed'
                            ? 'DDC Verification Needed'
                            : 'All',
                      })
                    }
                    className="flex w-full items-center justify-between py-2 text-left text-xs hover:text-[#0D7377]"
                  >
                    <span
                      className={`font-mono ${
                        item.ddc === 'DDC to be confirmed'
                          ? 'font-sans text-[#B45309]'
                          : 'text-slate-700'
                      }`}
                    >
                      {item.ddc}
                    </span>
                    <span className="font-mono font-semibold text-[#0F2342] tabular-nums">
                      {item.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
            <h3 className="mb-4 font-serif text-lg font-bold text-[#0F2342]">
              Recent Library Activity
            </h3>
            {state.activities.length === 0 ? (
              <p className="text-xs text-slate-500">No recent circulation or catalogue activity.</p>
            ) : (
              <ul className="space-y-3">
                {state.activities.slice(0, 6).map((act) => (
                  <li
                    key={act.id}
                    className="border-b border-[#EFECE4] pb-2.5 last:border-0 last:pb-0"
                  >
                    <p className="text-xs leading-relaxed text-slate-700">{act.description}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                      {new Date(act.timestamp).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <CsvImportModal isOpen={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
};
