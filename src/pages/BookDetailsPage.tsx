import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  History,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { BookCoverPlaceholder } from '../components/BookCoverPlaceholder';
import { EditBookModal } from '../components/EditBookModal';
import { buildPhysicalInspectionPlan } from '../constants/bibliographicResearch';
import { useLibrary } from '../context/LibraryContext';
import { BOOK_CATEGORIES, BookCategory, CopyCondition } from '../types/library';
import { isBookAwaitingPhysicalCheck, isBookIncompleteTitle } from '../utils/csvExporter';

export const BookDetailsPage: React.FC = () => {
  const {
    state,
    selectedBookId,
    navigateTo,
    getBookAvailability,
    isDemoAdmin,
    updateBookCategory,
    addPhysicalCopy,
    verifyBookCopiesAvailable,
    deletePhysicalCopy,
    requestConfirm,
    recentUndoSnapshot,
    undoLastEdit,
    dismissUndo,
  } = useLibrary();

  const [newAccNo, setNewAccNo] = useState('');
  const [newCondition, setNewCondition] = useState<CopyCondition>('Good');
  const [editingOpen, setEditingOpen] = useState(false);

  const book =
    state.books.find((b) => b.id === selectedBookId) || state.books[0] || null;

  const setVolumes = useMemo(() => {
    if (!book?.setName) return [];
    return state.books.filter((b) => b.setName === book.setName);
  }, [book?.setName, state.books]);

  const bookEditHistory = useMemo(() => {
    if (!book) return [];
    return state.editHistory.filter((entry) => entry.bookId === book.id);
  }, [book, state.editHistory]);

  if (!book) {
    return (
      <div className="rounded-xl border border-dashed border-[#DCD6C8] bg-white p-10 text-center">
        <h2 className="font-serif text-xl font-bold text-[#0F2342]">
          No Book Selected
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Add or import book records in the Catalogue to inspect individual bibliographic and physical copy details.
        </p>
        <button
          type="button"
          onClick={() => navigateTo('catalogue')}
          className="mt-5 rounded-lg bg-[#0D7377] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A5C60]"
        >
          Go to Book Catalogue
        </button>
      </div>
    );
  }

  const avail = getBookAvailability(book.id);
  const bookCopies = state.copies.filter((c) => c.bookId === book.id);
  const bookTransactions = state.transactions.filter((t) => t.bookId === book.id);
  const needsPhysicalCheck = isBookAwaitingPhysicalCheck(book);
  const hasIncompleteTitle = isBookIncompleteTitle(book);
  const inspectionPlan = needsPhysicalCheck ? buildPhysicalInspectionPlan(book) : null;

  const handleAddCopy = (e: React.FormEvent) => {
    e.preventDefault();
    addPhysicalCopy(book.id, newAccNo, newCondition);
    setNewAccNo('');
    setNewCondition('Good');
  };

  return (
    <div className="space-y-6">
      {/* Top Action & Switcher Row */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => navigateTo('catalogue')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F2342] hover:text-[#0D7377] whitespace-nowrap self-start"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Catalogue
        </button>

        <div className="flex items-center gap-2">
          <label htmlFor="book-detail-selector" className="text-xs text-slate-500 whitespace-nowrap">
            Inspect title:
          </label>
          <select
            id="book-detail-selector"
            value={book.id}
            onChange={(e) =>
              navigateTo('book-details', { bookId: parseInt(e.target.value, 10) })
            }
            className="max-w-xs rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs font-medium text-[#0F2342] focus:border-[#0D7377] focus:outline-none"
          >
            {state.books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.bookNumber ? `No. ${b.bookNumber} (#${b.id})` : `#${b.id}`} — {b.title}
              </option>
            ))}
          </select>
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

      {/* Main Bibliographic Record */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-8 md:flex-row">
          <div className="flex justify-center md:justify-start">
            <BookCoverPlaceholder
              title={book.title}
              category={book.category}
              ddc={book.ddc}
              size="lg"
            />
          </div>

          <div className="flex-1 space-y-6">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {book.bookNumber ? `Book No. ${book.bookNumber} · ` : ''}
                Catalogue ID #{book.id} · {book.category} · {book.language} · {book.verificationStatus}
                {book.isDemo ? ' · Demonstration Sample' : ''}
              </p>
              <h2 className="mt-1.5 font-serif text-2xl font-bold text-[#0F2342] sm:text-3xl">
                {book.title}
              </h2>
              {book.originalRegisterTitle && book.originalRegisterTitle !== book.title && (
                <p className="mt-1 text-xs text-slate-500">
                  Original shelf / register text preserved:{' '}
                  <span className="font-medium text-slate-700">
                    &ldquo;{book.originalRegisterTitle}&rdquo;
                  </span>
                </p>
              )}
              <p className="mt-1 text-base text-slate-600">
                {book.author ? `by ${book.author}` : 'Author to be confirmed'}
                {book.coAuthors ? ` & ${book.coAuthors}` : ''}
                {book.editor ? ` · Edited by ${book.editor}` : ''}
                {book.illustrator ? ` · Illustrated by ${book.illustrator}` : ''}
                {book.translator ? ` · Translated by ${book.translator}` : ''}
              </p>
            </div>

            {/* Duplicate / Incomplete Title / Verification Notice */}
            {(book.needsDuplicateReview ||
              hasIncompleteTitle ||
              needsPhysicalCheck ||
              book.copyVerificationNote) && (
              <div className="rounded-lg border border-[#EBD5A7] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] space-y-1.5">
                <p className="font-semibold">
                  {hasIncompleteTitle
                    ? 'Incomplete / Unreadable Title — Physical Book Check Required'
                    : book.needsDuplicateReview
                    ? 'Flagged for Duplicate / Edition Review'
                    : needsPhysicalCheck
                    ? 'Physical Shelf / Book Inspection Required'
                    : 'Shelf Verification Status'}
                </p>
                {inspectionPlan && (
                  <div className="space-y-1 text-[11px] leading-relaxed text-[#78350F]">
                    <p>
                      <strong>Missing Information:</strong> {inspectionPlan.missingInfo}
                    </p>
                    <p>
                      <strong>What Needs Checking:</strong> {inspectionPlan.exactCheckRequired}
                    </p>
                    <p>
                      <strong>Required Pages / Proof:</strong> {inspectionPlan.requiredPages}
                    </p>
                  </div>
                )}
                {book.copyVerificationNote && (
                  <p className="leading-relaxed">{book.copyVerificationNote}</p>
                )}
              </div>
            )}

            {/* Structured Definition Grid */}
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 border-y border-[#EFECE4] py-5 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">Catalogue ID / Book No.</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-[#0F2342] tabular-nums">
                  #{book.id}
                  {book.bookNumber ? (
                    <span className="ml-2 text-xs font-medium text-[#0D7377]">
                      (Book No. {book.bookNumber})
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">DDC Classification</dt>
                <dd className="mt-0.5 font-mono text-sm text-[#0F2342] tabular-nums">
                  {book.ddc || 'DDC to be confirmed (blank)'}
                  <span className="mt-0.5 block font-sans text-xs text-slate-500">
                    Status: {book.ddcVerificationStatus || 'Needs verification'}
                  </span>
                  {book.previousDdc && (
                    <span className="mt-0.5 block text-xs text-slate-500">
                      Previous DDC preserved: {book.previousDdc}
                    </span>
                  )}
                  {book.recommendedDdc && book.recommendedDdc !== book.ddc && (
                    <span className="mt-0.5 block text-xs font-medium text-[#B45309]">
                      Recommended DDC: {book.recommendedDdc}
                    </span>
                  )}
                  {book.localShelfLabel && (
                    <span className="mt-0.5 block text-xs text-slate-500">
                      Local shelf label: {book.localShelfLabel}
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Author Verification</dt>
                <dd className="mt-0.5 text-sm font-medium text-[#0F2342]">
                  {book.authorVerificationStatus || 'Unidentified'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Language</dt>
                <dd className="mt-0.5 text-sm font-medium text-[#0F2342]">
                  {book.language}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Category</dt>
                <dd className="mt-0.5 text-sm font-medium text-[#0F2342]">
                  {isDemoAdmin ? (
                    <select
                      value={book.category}
                      onChange={(e) =>
                        updateBookCategory(book.id, e.target.value as BookCategory)
                      }
                      className="rounded-md border border-[#DCD6C8] bg-[#FAF8F4] px-2 py-1 text-xs"
                    >
                      {BOOK_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  ) : (
                    book.category
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Availability Status</dt>
                <dd
                  className={`mt-0.5 text-sm font-semibold ${
                    avail.statusLabel === 'Available'
                      ? 'text-[#15803D]'
                      : avail.statusLabel === 'Availability not verified'
                      ? 'text-[#B45309]'
                      : 'text-[#B91C1C]'
                  }`}
                >
                  {avail.statusLabel}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Physical Copy Count</dt>
                <dd className="mt-0.5 font-mono text-sm text-[#0F2342] tabular-nums">
                  {avail.totalCopies !== null
                    ? `${avail.availableCopies} available / ${avail.totalCopies} total`
                    : avail.trackedCopyRecords > 1
                    ? `${avail.trackedCopyRecords} source entries (unverified)`
                    : 'Not verified'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Original Accession No(s)</dt>
                <dd className="mt-0.5 font-mono text-sm text-[#0F2342] tabular-nums">
                  {avail.accessionNumbers.length > 0
                    ? avail.accessionNumbers.join(', ')
                    : 'Not available'}
                </dd>
              </div>
              {(book.publisher || book.series) && (
                <>
                  <div>
                    <dt className="text-xs text-slate-500">Publisher</dt>
                    <dd className="mt-0.5 text-sm font-medium text-[#0F2342]">
                      {book.publisher || 'Not specified'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Series</dt>
                    <dd className="mt-0.5 text-sm font-medium text-[#0F2342]">
                      {book.series || 'Not specified'}
                    </dd>
                  </div>
                </>
              )}
              {(book.isbn || book.edition || book.publicationYear) && (
                <>
                  {book.isbn && (
                    <div>
                      <dt className="text-xs text-slate-500">ISBN</dt>
                      <dd className="mt-0.5 font-mono text-sm font-medium text-[#0F2342] tabular-nums">
                        {book.isbn}
                      </dd>
                    </div>
                  )}
                  {(book.publicationYear || book.edition) && (
                    <div>
                      <dt className="text-xs text-slate-500">Edition / Year</dt>
                      <dd className="mt-0.5 text-sm font-medium text-[#0F2342]">
                        {[book.edition, book.publicationYear].filter(Boolean).join(' · ')}
                      </dd>
                    </div>
                  )}
                </>
              )}
              {book.setName && (
                <div>
                  <dt className="text-xs text-slate-500">Encyclopedia / Set</dt>
                  <dd className="mt-0.5 text-sm font-medium text-[#0F2342]">
                    {book.setName}
                    {book.volumeNumber ? ` · ${book.volumeNumber}` : ''}
                    {book.volumeSubtitle ? ` (${book.volumeSubtitle})` : ''}
                  </dd>
                </div>
              )}
              {book.sourceSection && (
                <div>
                  <dt className="text-xs text-slate-500">Source Shelf Section</dt>
                  <dd className="mt-0.5 text-xs text-slate-700">
                    {book.sourceSection}
                    {book.sourceEntriesCount > 1
                      ? ` (${book.sourceEntriesCount} entries)`
                      : ''}
                  </dd>
                </div>
              )}
            </dl>

            {book.notes && (
              <p className="text-xs leading-relaxed text-slate-600">
                <strong className="text-[#0F2342]">Register Note:</strong> {book.notes}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setEditingOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#0F2342] bg-white px-4 py-2.5 text-sm font-medium text-[#0F2342] hover:bg-[#FAF8F4]"
              >
                <Pencil className="h-4 w-4 text-[#0D7377]" />
                Edit Book Details
              </button>
              {!book.copyCountVerified && (
                <button
                  type="button"
                  onClick={() => verifyBookCopiesAvailable(book.id)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0F2342] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1B365D]"
                >
                  <CheckCircle2 className="h-4 w-4 text-[#6EE7B7]" />
                  Verify Shelf Availability (Mark Available)
                </button>
              )}
              <button
                type="button"
                disabled={avail.availableCopies === 0}
                onClick={() => navigateTo('issue-return', { bookId: book.id })}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0D7377] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0A5C60] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <BookMarked className="h-4 w-4" />
                {avail.availableCopies > 0
                  ? 'Issue This Book'
                  : avail.statusLabel === 'Availability not verified'
                  ? 'Verify Copy Before Issuing'
                  : 'No Copies Available'}
              </button>
              <button
                type="button"
                onClick={() => navigateTo('admin')}
                className="rounded-lg border border-[#DCD6C8] bg-white px-4 py-2.5 text-sm font-medium text-[#0F2342] hover:bg-[#FAF8F4]"
              >
                Manage in Admin
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Bibliographic Research & Verified Sources */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <FileSearch className="h-4 w-4 text-[#0D7377]" />
            <h3 className="font-serif text-lg font-bold text-[#0F2342]">
              Bibliographic Research &amp; Verified Sources
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Confidence:{' '}
            <strong className="text-[#0F2342]">
              {book.researchConfidence || 'Unverified'}
            </strong>
            {book.researchDate ? ` · Audited ${book.researchDate}` : ''}
          </p>
        </div>

        {book.researchNotes && (
          <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] px-4 py-3 text-xs leading-relaxed text-slate-700">
            <strong className="text-[#0F2342]">Research Summary:</strong> {book.researchNotes}
          </div>
        )}

        {book.researchCitations && book.researchCitations.length > 0 ? (
          <div className="divide-y divide-[#EFECE4] rounded-lg border border-[#EFECE4]">
            {book.researchCitations.map((citation, idx) => (
              <div
                key={`${citation.sourceUrl}-${idx}`}
                className="flex flex-col justify-between gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-[#0F2342]">
                    {citation.sourceName}{' '}
                    <span className="font-normal text-slate-500">
                      ({citation.confidence} confidence · {citation.researchDate})
                    </span>
                  </p>
                  <p className="text-slate-600 leading-relaxed">{citation.confirmedInfo}</p>
                </div>
                <a
                  href={citation.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#0D7377] hover:underline whitespace-nowrap shrink-0"
                >
                  Inspect Source
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            No external bibliographic citations attached to this record yet.
          </p>
        )}
      </section>

      {/* Parent Encyclopedia / Multi-Volume Set Sibling List */}
      {book.setName && setVolumes.length > 0 && (
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 space-y-3">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0F2342]">
                <Layers className="h-4 w-4 text-[#0D7377]" />
                Volumes in {book.setName}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Shared DDC <span className="font-mono">{book.ddc}</span>
                {book.localShelfLabel ? ` · Local shelf sticker: ${book.localShelfLabel}` : ''}
                {' · '}
                {setVolumes.length} catalogued {setVolumes.length === 1 ? 'volume' : 'volumes'}
              </p>
              {book.knownOtherVolumes && (
                <p className="mt-1 text-xs text-[#0D7377]">
                  Other known volumes: {book.knownOtherVolumes}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {setVolumes.map((vol) => {
              const isCurrent = vol.id === book.id;
              return (
                <button
                  key={vol.id}
                  type="button"
                  onClick={() => navigateTo('book-details', { bookId: vol.id })}
                  className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    isCurrent
                      ? 'border-[#0D7377] bg-[#F2F8F8] font-semibold text-[#0F2342]'
                      : 'border-[#E6E1D6] bg-[#FAF8F4] text-slate-700 hover:border-[#0D7377]'
                  }`}
                >
                  <p className="font-mono text-[11px] text-slate-500">#{vol.id}</p>
                  <p className="truncate font-medium text-[#0F2342]">
                    {vol.volumeNumber || vol.title}
                    {vol.volumeSubtitle ? ` — ${vol.volumeSubtitle}` : ''}
                  </p>
                  {vol.sourceEntriesCount > 1 && (
                    <p className="mt-0.5 text-[11px] text-[#B45309]">
                      {vol.sourceEntriesCount} shelf entries
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Physical Copy Inventory */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#0F2342]">
              Physical Copy Inventory
            </h3>
            <p className="text-xs text-slate-500">
              Individual physical copies and tracked shelf entries separated from the unique title record.
            </p>
          </div>
          {!book.copyCountVerified && (
            <button
              type="button"
              onClick={() => verifyBookCopiesAvailable(book.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7377] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0A5C60] self-start"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Confirm on Shelf &amp; Mark Available
            </button>
          )}
        </div>

        {bookCopies.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#DCD6C8] bg-[#FAF8F4] p-6 text-center">
            <p className="text-sm font-medium text-[#0F2342]">
              Physical copy count not yet verified
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Because physical copy status has not yet been confirmed for this title, availability is
              marked as &ldquo;Availability not verified&rdquo; until a librarian confirms or registers a copy.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Copy ID</th>
                  <th className="px-4 py-2.5">Accession Number</th>
                  <th className="px-4 py-2.5">Condition / Source</th>
                  <th className="px-4 py-2.5">Status</th>
                  {isDemoAdmin && <th className="px-4 py-2.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {bookCopies.map((copy) => (
                  <tr key={copy.id}>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                      {copy.id}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-medium text-[#0F2342] tabular-nums">
                      {copy.accessionNumber || 'Not available'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      <span>{copy.condition}</span>
                      {copy.sourceNote && (
                        <span className="block text-[11px] text-slate-500">{copy.sourceNote}</span>
                      )}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-xs font-semibold ${
                        copy.status === 'Available'
                          ? 'text-[#15803D]'
                          : copy.status === 'Issued' || copy.status === 'Unverified'
                          ? 'text-[#B45309]'
                          : 'text-[#B91C1C]'
                      }`}
                    >
                      {copy.status === 'Unverified' ? 'Unverified (Shelf entry)' : copy.status}
                    </td>
                    {isDemoAdmin && (
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            requestConfirm({
                              title: 'Remove physical copy?',
                              message: `Remove copy ${
                                copy.accessionNumber || copy.id
                              } from "${book.title}"?`,
                              confirmLabel: 'Remove Copy',
                              destructive: true,
                              onConfirm: () => deletePhysicalCopy(copy.id),
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Librarian Copy Registration Form */}
        <form
          onSubmit={handleAddCopy}
          className="mt-5 flex flex-col gap-3 border-t border-[#EFECE4] pt-4 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label htmlFor="new-copy-acc" className="mb-1 block text-xs font-medium text-slate-600">
              Register Verified Physical Copy (Accession No, optional)
            </label>
            <input
              id="new-copy-acc"
              type="text"
              value={newAccNo}
              onChange={(e) => setNewAccNo(e.target.value)}
              placeholder="e.g. 1452 (leave blank if unnumbered)"
              className="w-full rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="sm:w-40">
            <label htmlFor="new-copy-cond" className="mb-1 block text-xs font-medium text-slate-600">
              Condition
            </label>
            <select
              id="new-copy-cond"
              value={newCondition}
              onChange={(e) => setNewCondition(e.target.value as CopyCondition)}
              className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
            >
              <option value="Good">Good</option>
              <option value="Fair">Fair</option>
              <option value="Worn">Worn</option>
              <option value="Unverified">Unverified</option>
            </select>
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F2342] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B365D] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Verified Copy
          </button>
        </form>
      </section>

      {/* Circulation History for This Title */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
        <h3 className="mb-3 font-serif text-lg font-bold text-[#0F2342]">
          Circulation History
        </h3>
        {bookTransactions.length === 0 ? (
          <p className="text-xs text-slate-500">
            No borrowing transactions have been recorded for this title yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] text-slate-600">
                <tr>
                  <th className="px-3 py-2">Transaction</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Issue Date</th>
                  <th className="px-3 py-2">Due Date</th>
                  <th className="px-3 py-2">Return Date</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {bookTransactions.map((tx) => {
                  const student = state.students.find((s) => s.id === tx.studentId);
                  return (
                    <tr key={tx.id}>
                      <td className="px-3 py-2 font-mono">{tx.id}</td>
                      <td className="px-3 py-2 font-medium text-[#0F2342]">
                        {student?.name || tx.studentId}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums">{tx.issueDate}</td>
                      <td className="px-3 py-2 font-mono tabular-nums">{tx.dueDate}</td>
                      <td className="px-3 py-2 font-mono tabular-nums">
                        {tx.returnDate || '—'}
                      </td>
                      <td
                        className={`px-3 py-2 font-medium ${
                          tx.status === 'Returned' ? 'text-[#15803D]' : 'text-[#B45309]'
                        }`}
                      >
                        {tx.status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Correction & Edit History for This Title */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
        <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#0D7377]" />
            <h3 className="font-serif text-lg font-bold text-[#0F2342]">
              Catalogue Correction &amp; Edit History
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setEditingOpen(true)}
            className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-[#0D7377] hover:underline"
          >
            <Pencil className="h-3.5 w-3.5" />
            Correct Fields for #{book.id}
          </button>
        </div>

        {bookEditHistory.length === 0 ? (
          <p className="text-xs text-slate-500">
            No edits have been logged for Book #{book.id} yet. Use &ldquo;Edit Book Details&rdquo;
            above to correct title, author, DDC number, copies, or verification status.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] text-slate-600">
                <tr>
                  <th className="px-3 py-2">Date &amp; Time</th>
                  <th className="px-3 py-2">Field Changed</th>
                  <th className="px-3 py-2">Previous Value</th>
                  <th className="px-3 py-2">New Value</th>
                  <th className="px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {bookEditHistory.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                      {new Date(entry.changedAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 font-medium text-[#0F2342]">
                      {entry.fieldChanged}
                    </td>
                    <td className="px-3 py-2 text-slate-500">{entry.previousValue}</td>
                    <td className="px-3 py-2 font-medium text-[#0D7377]">{entry.newValue}</td>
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

      <EditBookModal
        book={editingOpen ? book : null}
        onClose={() => setEditingOpen(false)}
      />
    </div>
  );
};
