import React, { useMemo, useState } from 'react';
import {
  BookCheck,
  BookMarked,
  CheckCircle2,
  Search,
  UserPlus,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';

type TxFilter = 'All' | 'Issued' | 'Overdue' | 'Returned';

function todayIso(): string {
  return new Date().toISOString().split('T')[0];
}

function defaultDueDateIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().split('T')[0];
}

export const IssueReturnPage: React.FC = () => {
  const {
    state,
    selectedBookId,
    getBookAvailability,
    isTransactionOverdue,
    issueBook,
    returnBook,
    addStudent,
    navigateTo,
  } = useLibrary();

  const [bookId, setBookId] = useState<string>(() =>
    selectedBookId ? String(selectedBookId) : state.books[0] ? String(state.books[0].id) : ''
  );
  const [copyId, setCopyId] = useState<string>('');
  const [studentId, setStudentId] = useState<string>(
    state.students[0] ? state.students[0].id : ''
  );
  const [issueDate, setIssueDate] = useState<string>(todayIso());
  const [dueDate, setDueDate] = useState<string>(defaultDueDateIso());
  const [notes, setNotes] = useState('');

  // Quick student registration toggle
  const [showQuickStudent, setShowQuickStudent] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickGrade, setQuickGrade] = useState('');
  const [quickContact, setQuickContact] = useState('');

  // Circulation list filters
  const [txFilter, setTxFilter] = useState<TxFilter>('Issued');
  const [searchQuery, setSearchQuery] = useState('');
  const [returnDates, setReturnDates] = useState<Record<string, string>>({});

  const selectedBookNum = bookId ? parseInt(bookId, 10) : null;
  const selectedBook = state.books.find((b) => b.id === selectedBookNum) || null;
  const selectedAvailability = selectedBook ? getBookAvailability(selectedBook.id) : null;

  const availableCopiesForSelected = useMemo(() => {
    if (!selectedBook || !selectedBook.copyCountVerified) return [];
    return state.copies.filter(
      (c) => c.bookId === selectedBook.id && c.status === 'Available'
    );
  }, [selectedBook, state.copies]);

  const handleBookChange = (newId: string) => {
    setBookId(newId);
    setCopyId('');
  };

  const handleIssueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBook) return;
    const chosenCopyId = copyId || availableCopiesForSelected[0]?.id;
    const ok = issueBook({
      bookId: selectedBook.id,
      copyId: chosenCopyId,
      studentId,
      issueDate,
      dueDate,
      notes,
    });
    if (ok) {
      setCopyId('');
      setNotes('');
    }
  };

  const handleQuickStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const created = addStudent({
      name: quickName,
      grade: quickGrade,
      contact: quickContact,
    });
    if (created) {
      setStudentId(created.id);
      setQuickName('');
      setQuickGrade('');
      setQuickContact('');
      setShowQuickStudent(false);
    }
  };

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.transactions.filter((tx) => {
      const overdue = isTransactionOverdue(tx);
      if (txFilter === 'Issued' && tx.status !== 'Issued') return false;
      if (txFilter === 'Overdue' && !overdue) return false;
      if (txFilter === 'Returned' && tx.status !== 'Returned') return false;

      if (!q) return true;
      const book = state.books.find((b) => b.id === tx.bookId);
      const student = state.students.find((s) => s.id === tx.studentId);
      const copy = state.copies.find((c) => c.id === tx.copyId);

      return (
        tx.id.toLowerCase().includes(q) ||
        (book?.title.toLowerCase().includes(q) ?? false) ||
        (student?.name.toLowerCase().includes(q) ?? false) ||
        (student?.id.toLowerCase().includes(q) ?? false) ||
        (copy?.accessionNumber.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    state.transactions,
    state.books,
    state.students,
    state.copies,
    txFilter,
    searchQuery,
    isTransactionOverdue,
  ]);

  const counts = useMemo(() => {
    const issued = state.transactions.filter((t) => t.status === 'Issued').length;
    const overdue = state.transactions.filter((t) => isTransactionOverdue(t)).length;
    const returned = state.transactions.filter((t) => t.status === 'Returned').length;
    return { all: state.transactions.length, issued, overdue, returned };
  }, [state.transactions, isTransactionOverdue]);

  return (
    <div className="space-y-8">
      {/* Issue Book Panel */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#0F2342]">
              Issue a Book
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Only titles with verified available physical copies can be issued.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowQuickStudent(!showQuickStudent)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] px-3 py-1.5 text-xs font-medium text-[#0F2342] hover:bg-[#EFECE4] self-start whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#0D7377]" />
            {showQuickStudent ? 'Hide Quick Registration' : 'Quick Register Student'}
          </button>
        </div>

        {/* Inline Quick Student Registration */}
        {showQuickStudent && (
          <form
            onSubmit={handleQuickStudentSubmit}
            className="mb-6 rounded-lg border border-[#D8E5E5] bg-[#F2F8F8] p-4"
          >
            <h3 className="mb-3 text-xs font-semibold text-[#0F2342]">
              Register New Student Member
            </h3>
            <div className="grid gap-3 sm:grid-cols-4">
              <input
                type="text"
                required
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                placeholder="Student full name *"
                className="rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs focus:border-[#0D7377] focus:outline-none"
              />
              <input
                type="text"
                required
                value={quickGrade}
                onChange={(e) => setQuickGrade(e.target.value)}
                placeholder="Class / Grade (e.g. Class 8A) *"
                className="rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs focus:border-[#0D7377] focus:outline-none"
              />
              <input
                type="text"
                value={quickContact}
                onChange={(e) => setQuickContact(e.target.value)}
                placeholder="Contact info (optional)"
                className="rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs focus:border-[#0D7377] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#0F2342] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B365D]"
              >
                Register &amp; Select
              </button>
            </div>
          </form>
        )}

        <form onSubmit={handleIssueSubmit} className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="issue-book-select" className="mb-1.5 block text-xs font-medium text-slate-700">
              Select Book Title *
            </label>
            <select
              id="issue-book-select"
              value={bookId}
              onChange={(e) => handleBookChange(e.target.value)}
              className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
            >
              <option value="">-- Select a book --</option>
              {state.books.map((b) => {
                const av = getBookAvailability(b.id);
                return (
                  <option key={b.id} value={b.id}>
                    #{b.id} {b.title} ({av.statusLabel})
                  </option>
                );
              })}
            </select>
            {selectedAvailability && (
              <p
                className={`mt-1.5 text-xs font-medium ${
                  selectedAvailability.statusLabel === 'Available'
                    ? 'text-[#15803D]'
                    : selectedAvailability.statusLabel === 'Availability not verified'
                    ? 'text-[#B45309]'
                    : 'text-[#B91C1C]'
                }`}
              >
                {selectedAvailability.statusLabel === 'Available'
                  ? `${selectedAvailability.availableCopies} of ${selectedAvailability.totalCopies} verified copies available`
                  : selectedAvailability.statusLabel === 'Availability not verified'
                  ? 'Availability not verified — register a physical copy in Book Details before issuing.'
                  : 'All recorded copies are currently issued.'}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="issue-copy-select" className="mb-1.5 block text-xs font-medium text-slate-700">
              Physical Copy (Accession No)
            </label>
            <select
              id="issue-copy-select"
              value={copyId || availableCopiesForSelected[0]?.id || ''}
              onChange={(e) => setCopyId(e.target.value)}
              disabled={availableCopiesForSelected.length === 0}
              className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] disabled:bg-slate-50 disabled:text-slate-400 focus:border-[#0D7377] focus:outline-none"
            >
              {availableCopiesForSelected.length === 0 ? (
                <option value="">No verified available copies</option>
              ) : (
                availableCopiesForSelected.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.accessionNumber ? `Acc. ${c.accessionNumber}` : c.id} ({c.condition})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label htmlFor="issue-student-select" className="mb-1.5 block text-xs font-medium text-slate-700">
              Student / Member *
            </label>
            <select
              id="issue-student-select"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
            >
              <option value="">-- Select registered student --</option>
              {state.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.grade} ({s.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="issue-date" className="mb-1.5 block text-xs font-medium text-slate-700">
              Issue Date *
            </label>
            <input
              id="issue-date"
              type="date"
              required
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="due-date" className="mb-1.5 block text-xs font-medium text-slate-700">
              Due Date *
            </label>
            <input
              id="due-date"
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="issue-notes" className="mb-1.5 block text-xs font-medium text-slate-700">
              Circulation Note (Optional)
            </label>
            <input
              id="issue-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Science fair reference"
              className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
            {selectedBook && !selectedBook.copyCountVerified ? (
              <button
                type="button"
                onClick={() => navigateTo('book-details', { bookId: selectedBook.id })}
                className="text-xs font-medium text-[#0D7377] hover:underline"
              >
                Open Book Details to verify &amp; register physical copy →
              </button>
            ) : (
              <span className="text-xs text-slate-500">
                Issuing reduces available copy count and logs a circulation record.
              </span>
            )}
            <button
              type="submit"
              disabled={availableCopiesForSelected.length === 0 || !studentId}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0D7377] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0A5C60] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <BookMarked className="h-4 w-4" />
              Confirm Book Issue
            </button>
          </div>
        </form>
      </section>

      {/* Active Borrowings, Overdue & Returns Table */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 space-y-4">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#0F2342]">
              Borrowing Records &amp; Returns
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Record returns, inspect due dates, and track overdue copies.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, book, or accession..."
              aria-label="Search borrowing records"
              className="w-full rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] py-2 pl-9 pr-3 text-xs text-[#102036] focus:border-[#0D7377] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Status Segmented Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['Issued', `Currently Issued (${counts.issued})`],
              ['Overdue', `Overdue (${counts.overdue})`],
              ['Returned', `Returned (${counts.returned})`],
              ['All', `All Records (${counts.all})`],
            ] as [TxFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTxFilter(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                txFilter === key
                  ? key === 'Overdue'
                    ? 'bg-[#B91C1C] text-white'
                    : 'bg-[#0F2342] text-white'
                  : 'bg-[#FAF8F4] text-slate-700 hover:bg-[#EFECE4]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#DCD6C8] bg-[#FAF8F4] p-8 text-center">
            <BookCheck className="mx-auto mb-2 h-6 w-6 text-slate-400" />
            <p className="text-sm font-medium text-[#0F2342]">
              No matching borrowing records
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Switch filter tabs or issue a book using the form above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Record</th>
                  <th className="px-3 py-2.5">Book &amp; Copy</th>
                  <th className="px-3 py-2.5">Student Member</th>
                  <th className="px-3 py-2.5">Issue Date</th>
                  <th className="px-3 py-2.5">Due Date</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Return Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {filteredTransactions.map((tx) => {
                  const book = state.books.find((b) => b.id === tx.bookId);
                  const copy = state.copies.find((c) => c.id === tx.copyId);
                  const student = state.students.find((s) => s.id === tx.studentId);
                  const overdue = isTransactionOverdue(tx);
                  const chosenReturnDate = returnDates[tx.id] || todayIso();

                  return (
                    <tr key={tx.id} className="hover:bg-[#FAF8F4]/70">
                      <td className="px-3 py-3 font-mono text-slate-500">{tx.id}</td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            book && navigateTo('book-details', { bookId: book.id })
                          }
                          className="font-semibold text-[#0F2342] hover:text-[#0D7377] hover:underline text-left"
                        >
                          {book?.title || `Book #${tx.bookId}`}
                        </button>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {copy?.accessionNumber
                            ? `Acc. ${copy.accessionNumber}`
                            : tx.copyId}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-[#0F2342]">
                          {student?.name || tx.studentId}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {student?.grade || ''} · {tx.studentId}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono tabular-nums whitespace-nowrap">
                        {tx.issueDate}
                      </td>
                      <td
                        className={`px-3 py-3 font-mono tabular-nums whitespace-nowrap ${
                          overdue ? 'font-semibold text-[#B91C1C]' : ''
                        }`}
                      >
                        {tx.dueDate}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {tx.status === 'Returned' ? (
                          <span className="font-medium text-[#15803D]">
                            Returned ({tx.returnDate})
                          </span>
                        ) : overdue ? (
                          <span className="font-semibold text-[#B91C1C]">Overdue</span>
                        ) : (
                          <span className="font-medium text-[#B45309]">Issued</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        {tx.status === 'Issued' ? (
                          <div className="inline-flex items-center gap-2">
                            <input
                              type="date"
                              aria-label={`Return date for ${tx.id}`}
                              value={chosenReturnDate}
                              onChange={(e) =>
                                setReturnDates((prev) => ({
                                  ...prev,
                                  [tx.id]: e.target.value,
                                }))
                              }
                              className="rounded border border-[#DCD6C8] bg-white px-2 py-1 font-mono text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => returnBook(tx.id, chosenReturnDate)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#0D7377] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#0A5C60]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Mark Returned
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">Completed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
