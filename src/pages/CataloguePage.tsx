import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CopyCheck,
  Download,
  FileSpreadsheet,
  History,
  Layers,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { CsvImportModal } from '../components/CsvImportModal';
import { DuplicateAuditPanel } from '../components/DuplicateAuditPanel';
import { EditBookModal } from '../components/EditBookModal';
import { useLibrary } from '../context/LibraryContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { isDuplicatePairPendingVerification } from '../services/duplicateAuditService';
import { matchesSearchTerms } from '../utils/unicodeSearch';
import {
  BOOK_CATEGORIES,
  BOOK_LANGUAGES,
  BookCategory,
  BookLanguage,
  BookTitle,
  VERIFICATION_STATUSES,
  VerificationStatus,
} from '../types/library';
import {
  downloadTextFile,
  generateCatalogueCsv,
  isBookAwaitingPhysicalCheck,
  isBookIncompleteTitle,
} from '../utils/csvExporter';

type SortOption = 'book-no-asc' | 'id-asc' | 'title-asc' | 'title-desc' | 'recent';
type AvailabilityFilter = 'All' | 'Available' | 'All Copies Issued' | 'Availability not verified';
type CatalogueViewMode = 'titles' | 'sets';

export const CataloguePage: React.FC = () => {
  const {
    state,
    catalogueSearch,
    setCatalogueSearch,
    catalogueVerificationFilter,
    setCatalogueVerificationFilter,
    navigateTo,
    getBookAvailability,
    isDemoAdmin,
    updateBookCategory,
    bulkUpdateBooks,
    recentUndoSnapshot,
    undoLastEdit,
    dismissUndo,
    notify,
  } = useLibrary();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedLanguage, setSelectedLanguage] = useState<'All' | BookLanguage>('All');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('All');
  const [sortBy, setSortBy] = useState<SortOption>('book-no-asc');
  const [viewMode, setViewMode] = useState<CatalogueViewMode>('titles');
  const [importOpen, setImportOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<BookTitle | null>(null);
  const [selectedBookIds, setSelectedBookIds] = useState<number[]>([]);
  const [bulkCategory, setBulkCategory] = useState<'' | BookCategory>('');
  const [bulkVerification, setBulkVerification] = useState<'' | VerificationStatus>('');
  const [showHistory, setShowHistory] = useState(false);
  const [showDuplicateReview, setShowDuplicateReview] = useState(false);
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const debouncedSearch = useDebouncedValue(catalogueSearch, 300);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    debouncedSearch,
    selectedCategory,
    selectedLanguage,
    availabilityFilter,
    catalogueVerificationFilter,
    sortBy,
    pageSize,
  ]);

  const pendingDuplicatePairsCount = useMemo(
    () => (state.duplicateReviewPairs || []).filter(isDuplicatePairPendingVerification).length,
    [state.duplicateReviewPairs]
  );

  const filteredBooks = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();

    const list = state.books.filter((book) => {
      if (selectedCategory !== 'All' && book.category !== selectedCategory) {
        return false;
      }

      if (selectedLanguage !== 'All' && book.language !== selectedLanguage) {
        return false;
      }

      const avail = getBookAvailability(book.id);
      if (availabilityFilter !== 'All') {
        if (availabilityFilter === 'Available' && avail.statusLabel !== 'Available') return false;
        if (
          availabilityFilter === 'All Copies Issued' &&
          avail.statusLabel !== 'All Copies Issued' &&
          avail.statusLabel !== 'Unavailable'
        ) {
          return false;
        }
        if (
          availabilityFilter === 'Availability not verified' &&
          avail.statusLabel !== 'Availability not verified'
        ) {
          return false;
        }
      }

      const vf = catalogueVerificationFilter;
      if (vf !== 'All') {
        if (vf === 'Repeated / Multi-entry') {
          if (book.sourceEntriesCount <= 1 && !book.needsDuplicateReview) return false;
        } else if (vf === 'Verified Author') {
          if (book.authorVerificationStatus !== 'Verified') return false;
        } else if (vf === 'Probable Author') {
          if (book.authorVerificationStatus !== 'Probable') return false;
        } else if (vf === 'Unidentified Author' || vf === 'Missing Author') {
          const isUnid =
            book.authorVerificationStatus === 'Unidentified' ||
            book.authorVerificationStatus === 'Needs physical book check' ||
            (!book.authorVerificationStatus &&
              (!book.author.trim() || book.author === 'Author to be confirmed'));
          if (!isUnid) return false;
        } else if (vf === 'DDC Verified') {
          const ddcOk =
            (book.ddcVerificationStatus === 'Verified' ||
              (!book.ddcVerificationStatus && book.ddc.trim() !== '')) &&
            book.ddc.trim() !== '';
          if (!ddcOk) return false;
        } else if (vf === 'DDC Verification Needed' || vf === 'Blank DDC') {
          const ddcOk =
            (book.ddcVerificationStatus === 'Verified' ||
              (!book.ddcVerificationStatus && book.ddc.trim() !== '')) &&
            book.ddc.trim() !== '';
          if (ddcOk) return false;
        } else if (vf === 'Incomplete Title') {
          if (!isBookIncompleteTitle(book)) return false;
        } else if (vf === 'Verified') {
          const strictOk =
            book.verificationStatus === 'Verified' &&
            book.authorVerificationStatus === 'Verified' &&
            book.ddcVerificationStatus === 'Verified' &&
            !isBookIncompleteTitle(book) &&
            !isBookAwaitingPhysicalCheck(book);
          if (!strictOk) return false;
        } else if (vf === 'Needs physical book check') {
          if (!isBookAwaitingPhysicalCheck(book)) return false;
        } else if (book.verificationStatus !== vf) {
          return false;
        }
      }

      if (!q) return true;

      const normalizedNumQuery = q.replace(/^(book\s*no\.?|no\.?|#)\s*/i, '').trim();
      const normalizedVolQuery = q.replace(/\bvolume\b/g, 'vol').replace(/\./g, '').trim();
      const accessionMatch = avail.accessionNumbers.some((acc) =>
        acc.toLowerCase().includes(q)
      );
      const volumeText = `${book.volumeNumber || ''} ${book.volumeSubtitle || ''} ${
        book.knownOtherVolumes || ''
      }`
        .toLowerCase()
        .replace(/\bvolume\b/g, 'vol')
        .replace(/\./g, '');

      return (
        matchesSearchTerms(
          [
            book.title,
            book.titleKannada,
            book.originalRegisterTitle,
            book.author,
            book.authorKannada,
            book.coAuthors,
            book.editor,
            book.illustrator,
            book.translator,
            book.ddc,
            book.previousDdc,
            book.recommendedDdc,
            book.category,
            book.publisher,
            book.series,
            book.isbn,
            book.publicationYear,
            book.localShelfLabel,
            book.setName,
            book.volumeNumber,
            book.volumeSubtitle,
            book.knownOtherVolumes,
            book.sourceSection,
            book.researchNotes,
            book.notes,
          ],
          debouncedSearch
        ) ||
        volumeText.includes(normalizedVolQuery) ||
        (book.bookNumber !== undefined &&
          normalizedNumQuery.length > 0 &&
          String(book.bookNumber).includes(normalizedNumQuery)) ||
        (normalizedNumQuery.length > 0 && String(book.id).includes(normalizedNumQuery)) ||
        accessionMatch
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'book-no-asc') {
        if (a.bookNumber !== undefined && b.bookNumber !== undefined) {
          return a.bookNumber - b.bookNumber;
        }
        if (a.bookNumber !== undefined) return -1;
        if (b.bookNumber !== undefined) return 1;
        return a.id - b.id;
      }
      if (sortBy === 'title-asc') return a.title.localeCompare(b.title);
      if (sortBy === 'title-desc') return b.title.localeCompare(a.title);
      if (sortBy === 'recent') {
        return a.addedAt < b.addedAt ? 1 : a.addedAt > b.addedAt ? -1 : b.id - a.id;
      }
      return a.id - b.id;
    });
  }, [
    state.books,
    debouncedSearch,
    catalogueVerificationFilter,
    selectedCategory,
    selectedLanguage,
    availabilityFilter,
    sortBy,
    getBookAvailability,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedBooks = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredBooks.slice(start, start + pageSize);
  }, [filteredBooks, safePage, pageSize]);

  const groupedSets = useMemo(() => {
    const map = new Map<string, BookTitle[]>();
    filteredBooks.forEach((book) => {
      if (!book.setName) return;
      const list = map.get(book.setName) || [];
      list.push(book);
      map.set(book.setName, list);
    });
    return Array.from(map.entries()).map(([setName, volumes]) => ({
      setName,
      volumes,
      ddc: volumes[0]?.ddc || '',
      localShelfLabel: volumes.find((v) => v.localShelfLabel)?.localShelfLabel,
      author: volumes.find((v) => v.author)?.author || '',
      knownOtherVolumes: volumes.find((v) => v.knownOtherVolumes)?.knownOtherVolumes,
      totalSourceRows: volumes.reduce((s, v) => s + (v.sourceEntriesCount || 1), 0),
    }));
  }, [filteredBooks]);

  const handleExportCsv = () => {
    if (state.books.length === 0) {
      notify('error', 'No catalogue records to export.');
      return;
    }
    const csv = generateCatalogueCsv(state.books, state.copies);
    downloadTextFile('st_dominics_library_catalogue.csv', csv);
    notify('success', 'Exported complete bibliographic & research catalogue to CSV.');
  };

  const resetFilters = () => {
    setCatalogueSearch('');
    setSelectedCategory('All');
    setSelectedLanguage('All');
    setAvailabilityFilter('All');
    setCatalogueVerificationFilter('All');
    setSortBy('book-no-asc');
  };

  const hasActiveFilters = Boolean(
    catalogueSearch ||
      selectedCategory !== 'All' ||
      selectedLanguage !== 'All' ||
      availabilityFilter !== 'All' ||
      catalogueVerificationFilter !== 'All'
  );

  const visibleBookIds = useMemo(
    () => paginatedBooks.map((b) => b.id),
    [paginatedBooks]
  );

  const selectedSet = useMemo(() => new Set(selectedBookIds), [selectedBookIds]);

  const allVisibleSelected =
    visibleBookIds.length > 0 && visibleBookIds.every((id) => selectedSet.has(id));

  const toggleSelectBook = (bookId: number) => {
    setSelectedBookIds((prev) =>
      prev.includes(bookId) ? prev.filter((id) => id !== bookId) : [...prev, bookId]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedBookIds((prev) => prev.filter((id) => !visibleBookIds.includes(id)));
    } else {
      setSelectedBookIds((prev) => Array.from(new Set([...prev, ...visibleBookIds])));
    }
  };

  const handleApplyBulkUpdate = () => {
    if (selectedBookIds.length === 0) return;
    if (!bulkCategory && !bulkVerification) {
      notify('error', 'Choose a Category or Verification Status to apply in bulk.');
      return;
    }
    const updatedCount = bulkUpdateBooks(selectedBookIds, {
      ...(bulkCategory ? { category: bulkCategory } : {}),
      ...(bulkVerification ? { verificationStatus: bulkVerification } : {}),
    });
    if (updatedCount > 0) {
      setSelectedBookIds([]);
      setBulkCategory('');
      setBulkVerification('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Actions */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#0F2342]">
            Unique-Title Book Catalogue
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Showing <span className="font-mono font-semibold tabular-nums">{filteredBooks.length}</span> of{' '}
            <span className="font-mono font-semibold tabular-nums">{state.books.length}</span> registered entries
            {' · '}Physical copy counts shown only where shelf-verified
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-[#DCD6C8] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('titles')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'titles'
                  ? 'bg-[#0F2342] text-white'
                  : 'text-slate-600 hover:text-[#0F2342]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              All Titles
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sets')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'sets'
                  ? 'bg-[#0F2342] text-white'
                  : 'text-slate-600 hover:text-[#0F2342]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Sets &amp; Volumes
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowDuplicateReview((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              showDuplicateReview || catalogueVerificationFilter === 'Potential Duplicate – Manual Review'
                ? 'border-[#0F2342] bg-[#0F2342] text-white'
                : 'border-[#DCD6C8] bg-white text-[#0F2342] hover:bg-[#FAF8F4]'
            }`}
          >
            <CopyCheck className="h-4 w-4" />
            Duplicate Review ({pendingDuplicatePairsCount})
          </button>

          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              showHistory
                ? 'border-[#0F2342] bg-[#0F2342] text-white'
                : 'border-[#DCD6C8] bg-white text-[#0F2342] hover:bg-[#FAF8F4]'
            }`}
          >
            <History className="h-4 w-4" />
            Edit History ({state.editHistory.length})
          </button>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3.5 py-2 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#0D7377]" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            title="Download full CSV backup with research citations, ISBNs, and DDC history"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3.5 py-2 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-[#0D7377]" />
            Export CSV Backup
          </button>
          <button
            type="button"
            onClick={() => navigateTo('admin')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7377] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0A5C60] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Book
          </button>
        </div>
      </div>

      {/* Recent Edit Undo Banner */}
      {recentUndoSnapshot && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#B8DDD9] bg-[#F2F8F8] px-4 py-3 text-xs sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-[#0F2342]">
            <RotateCcw className="h-4 w-4 shrink-0 text-[#0D7377]" />
            <span>
              <strong>Recent edit saved:</strong> {recentUndoSnapshot.label}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={undoLastEdit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2342] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1B365D]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo Recent Edit
            </button>
            <button
              type="button"
              onClick={dismissUndo}
              aria-label="Dismiss undo option"
              className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-[#0F2342]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Catalogue Edit & Correction History Panel */}
      {showHistory && (
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-5 space-y-3">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-serif text-lg font-bold text-[#0F2342]">
                Catalogue Edit &amp; Correction History
              </h3>
              <p className="text-xs text-slate-500">
                Tracks bibliographic research updates, manual single-record edits, bulk updates, and undo actions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="self-start rounded-lg border border-[#DCD6C8] px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-[#FAF8F4]"
            >
              Close History
            </button>
          </div>

          {state.editHistory.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#DCD6C8] bg-[#FAF8F4] p-4 text-xs text-slate-500">
              No catalogue edits recorded yet. Click the Pencil Edit button on any book to make corrections.
            </p>
          ) : (
            <div className="max-h-72 overflow-auto rounded-lg border border-[#EFECE4]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-[#E6E1D6] bg-[#FAF8F4] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Date &amp; Time</th>
                    <th className="px-3 py-2">Book ID &amp; Title</th>
                    <th className="px-3 py-2">Field Changed</th>
                    <th className="px-3 py-2">Previous Value</th>
                    <th className="px-3 py-2">New Value</th>
                    <th className="px-3 py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {state.editHistory.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#FAF8F4]/70">
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                        {new Date(entry.changedAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 max-w-[220px] truncate">
                        <button
                          type="button"
                          onClick={() => navigateTo('book-details', { bookId: entry.bookId })}
                          className="text-left hover:text-[#0D7377] hover:underline"
                          title={`#${entry.bookId} ${entry.bookTitle}`}
                        >
                          <span className="font-mono font-semibold text-[#0F2342]">
                            #{entry.bookId}
                          </span>{' '}
                          <span className="text-slate-700">{entry.bookTitle}</span>
                        </button>
                      </td>
                      <td className="px-3 py-2 font-medium text-[#0F2342] whitespace-nowrap">
                        {entry.fieldChanged}
                      </td>
                      <td className="px-3 py-2 text-slate-500 max-w-[200px] truncate" title={entry.previousValue}>
                        {entry.previousValue}
                      </td>
                      <td className="px-3 py-2 font-medium text-[#0D7377] max-w-[200px] truncate" title={entry.newValue}>
                        {entry.newValue}
                      </td>
                      <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                        {entry.changeSource}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Side-by-Side Potential Duplicate Review Desk */}
      {(showDuplicateReview ||
        catalogueVerificationFilter === 'Potential Duplicate – Manual Review') && (
        <DuplicateAuditPanel compact />
      )}

      {/* Search & Filter Controls */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-4 sm:p-5 space-y-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={catalogueSearch}
              onChange={(e) => setCatalogueSearch(e.target.value)}
              placeholder="Search English/Kannada title, author, accession/book no., DDC, publisher..."
              aria-label="Search book catalogue"
              className="w-full rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] py-2 pl-9 pr-3 text-sm text-[#102036] focus:border-[#0D7377] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by language"
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value as 'All' | BookLanguage)}
              className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
            >
              <option value="All">All Languages</option>
              {BOOK_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by availability"
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value as AvailabilityFilter)}
              className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
            >
              <option value="All">All Availability</option>
              <option value="Available">Available</option>
              <option value="All Copies Issued">All Copies Issued</option>
              <option value="Availability not verified">Not verified</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by verification status"
              value={catalogueVerificationFilter}
              onChange={(e) => setCatalogueVerificationFilter(e.target.value)}
              className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
            >
              <option value="All">All Verification</option>
              <option value="Verified">Fully Verified</option>
              <option value="Probable">Probable</option>
              <option value="Potential Duplicate – Manual Review">
                Potential Duplicate – Manual Review
              </option>
              <option value="Needs physical book check">Needs Physical Check</option>
              <option value="Verified Author">Verified Author</option>
              <option value="Probable Author">Probable Author</option>
              <option value="Unidentified Author">Unidentified Author</option>
              <option value="DDC Verified">DDC Verified</option>
              <option value="DDC Verification Needed">DDC Verification Needed</option>
              <option value="Incomplete Title">Incomplete / Unreadable Title</option>
              <option value="Repeated / Multi-entry">Repeated / Multi-entry</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <div className="relative">
              <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <select
                aria-label="Sort books"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="w-full rounded-lg border border-[#DCD6C8] bg-white py-2 pl-8 pr-3 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              >
                <option value="book-no-asc">Book No. (1–N first)</option>
                <option value="id-asc">Catalogue ID (1–N)</option>
                <option value="title-asc">Title (A–Z)</option>
                <option value="title-desc">Title (Z–A)</option>
                <option value="recent">Recently Added</option>
              </select>
            </div>
          </div>
        </div>

        {/* Interactive Category Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              selectedCategory === 'All'
                ? 'bg-[#0F2342] text-white'
                : 'bg-[#FAF8F4] text-slate-700 hover:bg-[#EFECE4]'
            }`}
          >
            All Categories
          </button>
          {BOOK_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCategory === category
                  ? 'bg-[#0D7377] text-white'
                  : 'bg-[#FAF8F4] text-slate-700 hover:bg-[#EFECE4]'
              }`}
            >
              {category}
            </button>
          ))}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#0F2342]"
            >
              <X className="h-3.5 w-3.5" />
              Reset filters
            </button>
          )}
        </div>
      </section>

      {/* Bulk Edit Toolbar (Category & Verification Status Only — Never Titles/Authors) */}
      {selectedBookIds.length > 0 && (
        <section className="rounded-xl border border-[#0D7377]/35 bg-[#FAF8F4] p-4 space-y-3">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-[#0D7377]" />
              <p className="text-xs font-semibold text-[#0F2342]">
                Bulk Edit Selected Records ({selectedBookIds.length} selected)
              </p>
            </div>
            <p className="text-[11px] text-slate-600">
              Individual titles, authors, and DDC numbers remain locked against accidental bulk overwrite.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Bulk edit category"
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value as '' | BookCategory)}
              className="rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#0F2342] focus:border-[#0D7377] focus:outline-none"
            >
              <option value="">Category: Keep existing</option>
              {BOOK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  Set Category → {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Bulk edit verification status"
              value={bulkVerification}
              onChange={(e) =>
                setBulkVerification(e.target.value as '' | VerificationStatus)
              }
              className="rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs text-[#0F2342] focus:border-[#0D7377] focus:outline-none"
            >
              <option value="">Verification: Keep existing</option>
              {VERIFICATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  Set Verification → {status}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleApplyBulkUpdate}
              disabled={!bulkCategory && !bulkVerification}
              className="rounded-lg bg-[#0D7377] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0A5C60] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Apply Bulk Update
            </button>

            <button
              type="button"
              onClick={() => setSelectedBookIds([])}
              className="ml-auto text-xs font-medium text-slate-600 hover:text-[#0F2342]"
            >
              Clear Selection
            </button>
          </div>
        </section>
      )}

      {/* Sets & Multi-Volume Grouped View */}
      {viewMode === 'sets' ? (
        groupedSets.length === 0 ? (
          <section className="rounded-xl border border-dashed border-[#DCD6C8] bg-white p-10 text-center">
            <p className="font-serif text-lg font-semibold text-[#0F2342]">
              No encyclopedia or multi-volume sets match the current filters.
            </p>
            <p className="mt-1.5 text-sm text-slate-500">
              Reset your filters or switch to All Titles to inspect individual records.
            </p>
            <button
              type="button"
              onClick={() => {
                resetFilters();
                setViewMode('sets');
              }}
              className="mt-4 rounded-lg bg-[#0F2342] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B365D]"
            >
              Show All Encyclopedia Sets
            </button>
          </section>
        ) : (
          <div className="space-y-5">
            {groupedSets.map((group) => (
              <section
                key={group.setName}
                className="overflow-hidden rounded-xl border border-[#E6E1D6] bg-white"
              >
                <div className="border-b border-[#E6E1D6] bg-[#FAF8F4] px-5 py-4">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div>
                      <h3 className="font-serif text-lg font-bold text-[#0F2342]">
                        {group.setName}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {group.author ? `Editor / Authority: ${group.author} · ` : ''}
                        <span className="font-mono tabular-nums">
                          DDC {group.ddc || 'Not available'}
                        </span>
                        {group.localShelfLabel
                          ? ` · Local shelf sticker: ${group.localShelfLabel}`
                          : ''}
                        {' · '}
                        <span className="font-mono font-semibold text-[#0F2342] tabular-nums">
                          {group.volumes.length}
                        </span>{' '}
                        catalogued {group.volumes.length === 1 ? 'volume' : 'volumes'}
                        {group.totalSourceRows > group.volumes.length
                          ? ` (${group.totalSourceRows} shelf entries)`
                          : ''}
                      </p>
                      {group.knownOtherVolumes && (
                        <p className="mt-1 text-xs text-[#0D7377]">
                          Other known volumes in set: {group.knownOtherVolumes}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-[#EFECE4]">
                  {group.volumes.map((vol) => {
                    const avail = getBookAvailability(vol.id);
                    return (
                      <div
                        key={vol.id}
                        className="flex flex-col justify-between gap-2 px-5 py-3 text-sm hover:bg-[#FAF8F4]/70 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => navigateTo('book-details', { bookId: vol.id })}
                            className="text-left font-semibold text-[#0F2342] hover:text-[#0D7377] hover:underline"
                          >
                            <span className="mr-2 font-mono text-xs text-slate-500 tabular-nums">
                              #{vol.id}
                            </span>
                            {vol.volumeNumber || vol.title}
                            {vol.volumeSubtitle ? ` — ${vol.volumeSubtitle}` : ''}
                          </button>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {vol.title}
                            {vol.sourceEntriesCount > 1
                              ? ` · ${vol.sourceEntriesCount} shelf entries preserved`
                              : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-4 text-xs shrink-0">
                          <span className="font-mono text-slate-600 tabular-nums">
                            DDC {vol.ddc || '—'}
                          </span>
                          <span
                            className={`font-medium ${
                              avail.statusLabel === 'Available'
                                ? 'text-[#15803D]'
                                : avail.statusLabel === 'Availability not verified'
                                ? 'text-[#B45309]'
                                : 'text-[#B91C1C]'
                            }`}
                          >
                            {avail.statusLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingBook(vol)}
                            aria-label={`Edit ${vol.title}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[#DCD6C8] bg-white px-2.5 py-1 font-medium text-[#0F2342] hover:border-[#0D7377] hover:text-[#0D7377]"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => navigateTo('book-details', { bookId: vol.id })}
                            className="font-medium text-[#0D7377] hover:underline"
                          >
                            Inspect →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )
      ) : filteredBooks.length === 0 ? (
        <section className="rounded-xl border border-dashed border-[#DCD6C8] bg-white p-10 text-center">
          <p className="font-serif text-lg font-semibold text-[#0F2342]">
            {state.books.length === 0
              ? 'The digital catalogue is currently empty.'
              : 'No books matched your search or filter criteria.'}
          </p>
          <p className="mt-1.5 text-sm text-slate-500">
            {state.books.length === 0
              ? 'Import your CSV from the school working list or add a book record manually.'
              : 'Try clearing some filters or searching with fewer words.'}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            {state.books.length > 0 ? (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg bg-[#0F2342] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B365D]"
              >
                Clear All Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="rounded-lg bg-[#0D7377] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A5C60]"
              >
                Import Catalogue CSV
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-[#E6E1D6] bg-white">
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="w-10 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      aria-label="Select all visible books for bulk editing"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      className="h-4 w-4 accent-[#0D7377] cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3">No. / ID</th>
                  <th className="px-4 py-3">Title, Contributors, Publisher &amp; Series</th>
                  <th className="px-4 py-3">DDC</th>
                  <th className="px-4 py-3">Category &amp; Language</th>
                  <th className="px-4 py-3 text-right">Copies</th>
                  <th className="px-4 py-3">Verification &amp; Shelf Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {paginatedBooks.map((book) => {
                  const avail = getBookAvailability(book.id);
                  const isSelected = selectedSet.has(book.id);
                  const authorDisplay = [
                    book.author || 'Author to be confirmed',
                    book.coAuthors ? `& ${book.coAuthors}` : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  const verColorClass =
                    book.verificationStatus === 'Verified'
                      ? 'text-[#15803D]'
                      : book.verificationStatus === 'Probable'
                      ? 'text-[#0D7377]'
                      : 'text-[#B45309]';

                  return (
                    <tr
                      key={book.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-[#F2F8F8]/80' : 'hover:bg-[#FAF8F4]/80'
                      }`}
                    >
                      <td className="px-3 py-3 text-center align-top">
                        <input
                          type="checkbox"
                          aria-label={`Select book #${book.id} ${book.title}`}
                          checked={isSelected}
                          onChange={() => toggleSelectBook(book.id)}
                          className="mt-0.5 h-4 w-4 accent-[#0D7377] cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0F2342] tabular-nums align-top whitespace-nowrap">
                        {book.bookNumber !== undefined ? (
                          <div>
                            <span>No. {book.bookNumber}</span>
                            <span className="mt-0.5 block text-[11px] font-normal text-slate-400">
                              ID #{book.id}
                            </span>
                          </div>
                        ) : (
                          <span>#{book.id}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <button
                          type="button"
                          onClick={() => navigateTo('book-details', { bookId: book.id })}
                          className="text-left group"
                        >
                          <p className="font-semibold text-[#0F2342] group-hover:text-[#0D7377] group-hover:underline">
                            {book.title}
                          </p>
                          {book.titleKannada && (
                            <p className="mt-0.5 text-xs font-medium text-[#0D7377]">
                              {book.titleKannada}
                            </p>
                          )}
                          {book.originalRegisterTitle && book.originalRegisterTitle !== book.title && (
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              Register text: &ldquo;{book.originalRegisterTitle}&rdquo;
                            </p>
                          )}
                          <p className="mt-0.5 text-xs text-slate-600">
                            {authorDisplay}
                            {book.authorKannada ? ` (${book.authorKannada})` : ''}
                            {book.editor ? ` · Ed: ${book.editor}` : ''}
                            {book.setName ? ` · Set: ${book.setName}` : ''}
                            {book.volumeNumber ? ` (${book.volumeNumber})` : ''}
                          </p>
                          {(book.publisher || book.series || book.isbn || book.publicationYear) && (
                            <p className="mt-0.5 text-[11px] text-[#0D7377]">
                              {[
                                book.series ? `Series: ${book.series}` : '',
                                book.publisher ? `Publisher: ${book.publisher}` : '',
                                book.isbn ? `ISBN: ${book.isbn}` : '',
                                book.publicationYear ? `(${book.publicationYear})` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          {(book.sourceEntriesCount > 1 ||
                            book.needsDuplicateReview ||
                            isBookIncompleteTitle(book)) && (
                            <p className="mt-0.5 text-[11px] font-medium text-[#B45309]">
                              {[
                                isBookIncompleteTitle(book) ? 'Incomplete / unreadable title' : '',
                                book.sourceEntriesCount > 1
                                  ? `${book.sourceEntriesCount} source entries`
                                  : '',
                                book.needsDuplicateReview ? 'Flagged for copy review' : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap align-top">
                        <div>
                          {book.ddc || (
                            <span className="font-sans text-[11px] text-[#B45309]">
                              DDC to be confirmed
                            </span>
                          )}
                        </div>
                        {book.previousDdc && (
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            Prev: {book.previousDdc}
                          </div>
                        )}
                        {book.recommendedDdc && book.recommendedDdc !== book.ddc && (
                          <div className="mt-0.5 text-[11px] text-[#B45309]">
                            Rec: {book.recommendedDdc}
                          </div>
                        )}
                        {book.localShelfLabel && (
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            Shelf: {book.localShelfLabel}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 align-top">
                        {isDemoAdmin ? (
                          <select
                            aria-label={`Category for ${book.title}`}
                            value={book.category}
                            onChange={(e) =>
                              updateBookCategory(book.id, e.target.value as BookCategory)
                            }
                            className="rounded-md border border-[#DCD6C8] bg-white px-2 py-1 text-xs text-[#0F2342] focus:border-[#0D7377] focus:outline-none"
                          >
                            {BOOK_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span>{book.category}</span>
                        )}
                        <p className="mt-0.5 text-[11px] text-slate-500">{book.language}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap align-top">
                        {avail.totalCopies !== null ? (
                          <span className="text-[#0F2342]">
                            {avail.availableCopies}/{avail.totalCopies}
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            {avail.trackedCopyRecords > 1
                              ? `${avail.trackedCopyRecords} entries (unverified)`
                              : 'Not verified'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs align-top">
                        <p className={`font-semibold ${verColorClass}`}>
                          {book.verificationStatus}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Author: {book.authorVerificationStatus || 'Unidentified'} · Shelf:{' '}
                          {avail.statusLabel}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingBook(book)}
                          aria-label={`Edit book #${book.id} ${book.title}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DCD6C8] bg-white px-2.5 py-1 text-xs font-medium text-[#0F2342] hover:border-[#0D7377] hover:text-[#0D7377]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="divide-y divide-[#EFECE4] md:hidden">
            {paginatedBooks.map((book) => {
              const avail = getBookAvailability(book.id);
              const isSelected = selectedSet.has(book.id);
              return (
                <div
                  key={book.id}
                  className={`p-4 space-y-2 ${isSelected ? 'bg-[#F2F8F8]/70' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Select book #${book.id} ${book.title}`}
                        checked={isSelected}
                        onChange={() => toggleSelectBook(book.id)}
                        className="mt-1 h-4 w-4 shrink-0 accent-[#0D7377] cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => navigateTo('book-details', { bookId: book.id })}
                        className="text-left"
                      >
                        <p className="font-semibold text-[#0F2342] hover:text-[#0D7377]">
                          {book.title}
                        </p>
                        {book.titleKannada && (
                          <p className="mt-0.5 text-xs font-medium text-[#0D7377]">
                            {book.titleKannada}
                          </p>
                        )}
                        <p className="mt-0.5 text-xs text-slate-500">
                          {book.author || 'Author to be confirmed'}
                          {book.authorKannada ? ` (${book.authorKannada})` : ''}
                          {book.coAuthors ? ` & ${book.coAuthors}` : ''}
                        </p>
                        {(book.series || book.publisher || book.isbn) && (
                          <p className="mt-0.5 text-[11px] text-[#0D7377]">
                            {[
                              book.series && `Series: ${book.series}`,
                              book.publisher && `Publisher: ${book.publisher}`,
                              book.isbn && `ISBN: ${book.isbn}`,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </button>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#0F2342] tabular-nums shrink-0">
                      {book.bookNumber !== undefined ? `No. ${book.bookNumber}` : `#${book.id}`}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                    <span>{book.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{book.language}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      DDC: {book.ddc || 'To be confirmed'}
                      {book.previousDdc ? ` (Prev: ${book.previousDdc})` : ''}
                      {book.localShelfLabel ? ` (Shelf: ${book.localShelfLabel})` : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Copies:{' '}
                      {avail.totalCopies !== null
                        ? `${avail.availableCopies}/${avail.totalCopies}`
                        : avail.trackedCopyRecords > 1
                        ? `${avail.trackedCopyRecords} entries (unverified)`
                        : 'Not verified'}
                    </span>
                  </div>

                  {(book.sourceEntriesCount > 1 ||
                    book.needsDuplicateReview ||
                    isBookIncompleteTitle(book)) && (
                    <p className="text-[11px] font-medium text-[#B45309]">
                      {[
                        isBookIncompleteTitle(book) ? 'Incomplete title' : '',
                        book.sourceEntriesCount > 1
                          ? `${book.sourceEntriesCount} source entries`
                          : '',
                        book.needsDuplicateReview ? 'Flagged for review' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span
                      className={`font-medium ${
                        book.verificationStatus === 'Verified'
                          ? 'text-[#15803D]'
                          : book.verificationStatus === 'Probable'
                          ? 'text-[#0D7377]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      {book.verificationStatus} · {avail.statusLabel}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setEditingBook(book)}
                        aria-label={`Edit book #${book.id} ${book.title}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DCD6C8] bg-white px-2.5 py-1 font-medium text-[#0F2342]"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateTo('book-details', { bookId: book.id })}
                        className="font-medium text-[#0D7377]"
                      >
                        View Details →
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Footer (25 / 50 / 100 per page for 5,000+ catalogue scalability) */}
          <div className="flex flex-col gap-3 border-t border-[#E6E1D6] bg-[#FAF8F4] px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="tabular-nums">
                Showing{' '}
                <strong className="text-[#0F2342]">
                  {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, filteredBooks.length)}
                </strong>{' '}
                of <strong className="text-[#0F2342]">{filteredBooks.length.toLocaleString()}</strong>{' '}
                {filteredBooks.length === 1 ? 'title' : 'titles'}
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                aria-label="Catalogue rows per page"
                className="rounded-md border border-[#DCD6C8] bg-white px-2 py-1 text-xs text-[#0F2342]"
              >
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-md border border-[#DCD6C8] bg-white px-2.5 py-1 font-medium text-[#0F2342] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <span className="font-mono text-xs text-[#0F2342] tabular-nums">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-md border border-[#DCD6C8] bg-white px-2.5 py-1 font-medium text-[#0F2342] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}

      <CsvImportModal isOpen={importOpen} onClose={() => setImportOpen(false)} />
      <EditBookModal book={editingBook} onClose={() => setEditingBook(null)} />
    </div>
  );
};
