import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, CheckCheck, Info, Send, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import {
  BOOK_CATEGORIES,
  BookCategory,
  ExchangeStatus,
  ExchangeType,
} from '../types/library';

export const BookExchangePage: React.FC = () => {
  const {
    state,
    submitExchangeRequest,
    updateExchangeStatus,
    isDemoAdmin,
    requestConfirm,
  } = useLibrary();

  const [type, setType] = useState<ExchangeType>('Exchange');
  const [bookTitle, setBookTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState<BookCategory>('Stories & Literature');
  const [offeredInReturn, setOfferedInReturn] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [contributorGrade, setContributorGrade] = useState('');
  const [condition, setCondition] = useState<'Like New' | 'Good' | 'Fair' | 'Worn'>('Good');

  const [statusFilter, setStatusFilter] = useState<'All' | ExchangeStatus>('All');
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'All') return state.exchanges;
    return state.exchanges.filter((e) => e.status === statusFilter);
  }, [state.exchanges, statusFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookTitle.trim() || !contributorName.trim() || !contributorGrade.trim()) {
      return;
    }
    submitExchangeRequest({
      type,
      bookTitle,
      author,
      category,
      offeredInReturn: type === 'Exchange' ? offeredInReturn : undefined,
      contributorName,
      contributorGrade,
      condition,
    });
    setBookTitle('');
    setAuthor('');
    setOfferedInReturn('');
    setContributorName('');
    setContributorGrade('');
    setCondition('Good');
  };

  return (
    <div className="space-y-8">
      {/* Clear Separation Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-[#D8E5E5] bg-[#F2F8F8] p-4 text-xs text-[#102036]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" />
        <p className="leading-relaxed">
          <strong>Student Book Exchange &amp; Donation Program:</strong> Submissions here are
          tracked separately from St. Dominic&apos;s official library register inventory. Approved
          donations are reviewed by the librarian before any accession number is assigned.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Submission Form */}
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2.5">
            <ArrowLeftRight className="h-5 w-5 text-[#0D7377]" />
            <h2 className="font-serif text-xl font-bold text-[#0F2342]">
              Submit Exchange or Donation
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                Request Type
              </span>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#FAF8F4] p-1 border border-[#E6E1D6]">
                {(['Exchange', 'Donation'] as ExchangeType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setType(t)}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                      type === t
                        ? 'bg-[#0F2342] text-white'
                        : 'text-slate-600 hover:text-[#0F2342]'
                    }`}
                  >
                    Book {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="exc-title" className="mb-1 block text-xs font-medium text-slate-700">
                Book Title *
              </label>
              <input
                id="exc-title"
                type="text"
                required
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="Enter exact title of the book"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="exc-author" className="mb-1 block text-xs font-medium text-slate-700">
                  Author (if known)
                </label>
                <input
                  id="exc-author"
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="exc-cat" className="mb-1 block text-xs font-medium text-slate-700">
                  Category
                </label>
                <select
                  id="exc-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BookCategory)}
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                >
                  {BOOK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {type === 'Exchange' && (
              <div>
                <label htmlFor="exc-offered" className="mb-1 block text-xs font-medium text-slate-700">
                  Book Offered / Requested in Exchange
                </label>
                <input
                  id="exc-offered"
                  type="text"
                  value={offeredInReturn}
                  onChange={(e) => setOfferedInReturn(e.target.value)}
                  placeholder="e.g. Seeking Science Quiz or offering Malgudi Days"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="exc-name" className="mb-1 block text-xs font-medium text-slate-700">
                  Contributor Name *
                </label>
                <input
                  id="exc-name"
                  type="text"
                  required
                  value={contributorName}
                  onChange={(e) => setContributorName(e.target.value)}
                  placeholder="Student name"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="exc-grade" className="mb-1 block text-xs font-medium text-slate-700">
                  Class / Grade *
                </label>
                <input
                  id="exc-grade"
                  type="text"
                  required
                  value={contributorGrade}
                  onChange={(e) => setContributorGrade(e.target.value)}
                  placeholder="e.g. Class 9A"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="exc-condition" className="mb-1 block text-xs font-medium text-slate-700">
                Book Condition
              </label>
              <select
                id="exc-condition"
                value={condition}
                onChange={(e) =>
                  setCondition(e.target.value as 'Like New' | 'Good' | 'Fair' | 'Worn')
                }
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
              >
                <option value="Like New">Like New</option>
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
                <option value="Worn">Worn</option>
              </select>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0D7377] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0A5C60]"
            >
              <Send className="h-4 w-4" />
              Submit {type} Request
            </button>
          </form>
        </section>

        {/* Exchange & Donation Requests List */}
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 lg:col-span-7 space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-serif text-xl font-bold text-[#0F2342]">
                Exchange &amp; Donation Requests
              </h2>
              <p className="text-xs text-slate-500">
                {isDemoAdmin
                  ? 'Librarian mode active: review, approve, reject, or complete requests.'
                  : 'Track status of student book sharing proposals.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Pending', 'Approved', 'Completed', 'Rejected'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#0F2342] text-white'
                    : 'bg-[#FAF8F4] text-slate-700 hover:bg-[#EFECE4]'
                }`}
              >
                {st} (
                {st === 'All'
                  ? state.exchanges.length
                  : state.exchanges.filter((e) => e.status === st).length}
                )
              </button>
            ))}
          </div>

          {filteredRequests.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#DCD6C8] bg-[#FAF8F4] p-8 text-center">
              <p className="text-sm font-medium text-[#0F2342]">
                No exchange or donation requests in this status.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFECE4]">
              {filteredRequests.map((req) => (
                <div key={req.id} className="py-4 space-y-2.5">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        {req.id} · Book {req.type} · {req.category} · Submitted {req.submittedAt}
                        {req.isDemo ? ' · Demo' : ''}
                      </p>
                      <h3 className="mt-0.5 text-base font-semibold text-[#0F2342]">
                        {req.bookTitle}
                      </h3>
                      <p className="text-xs text-slate-600">
                        Contributor: <strong>{req.contributorName}</strong> ({req.contributorGrade}) ·
                        Condition: <strong>{req.condition}</strong>
                        {req.author ? ` · Author: ${req.author}` : ''}
                      </p>
                      {req.offeredInReturn && (
                        <p className="mt-0.5 text-xs text-slate-600">
                          Exchange note: {req.offeredInReturn}
                        </p>
                      )}
                    </div>

                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        req.status === 'Approved'
                          ? 'text-[#0D7377]'
                          : req.status === 'Completed'
                          ? 'text-[#15803D]'
                          : req.status === 'Rejected'
                          ? 'text-[#B91C1C]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      Status: {req.status}
                    </span>
                  </div>

                  {req.librarianNote && (
                    <p className="rounded-md bg-[#FAF8F4] px-3 py-1.5 text-xs text-slate-600">
                      <strong>Librarian note:</strong> {req.librarianNote}
                    </p>
                  )}

                  {/* Librarian Review Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {req.status === 'Pending' && (
                      <>
                        <input
                          type="text"
                          value={noteInputs[req.id] || ''}
                          onChange={(e) =>
                            setNoteInputs((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional review note..."
                          aria-label={`Review note for ${req.bookTitle}`}
                          className="min-w-[180px] flex-1 rounded-md border border-[#DCD6C8] bg-white px-2.5 py-1 text-xs focus:border-[#0D7377] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateExchangeStatus(req.id, 'Approved', noteInputs[req.id])
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-[#0D7377] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#0A5C60]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            requestConfirm({
                              title: 'Reject exchange request?',
                              message: `Mark "${req.bookTitle}" from ${req.contributorName} as Rejected?`,
                              confirmLabel: 'Reject Request',
                              destructive: true,
                              onConfirm: () =>
                                updateExchangeStatus(req.id, 'Rejected', noteInputs[req.id]),
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[#F2C4C4] bg-[#FEF4F4] px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FDE8E8]"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </>
                    )}

                    {req.status === 'Approved' && (
                      <button
                        type="button"
                        onClick={() => updateExchangeStatus(req.id, 'Completed')}
                        className="inline-flex items-center gap-1 rounded-md bg-[#15803D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#166534]"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark Completed
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
