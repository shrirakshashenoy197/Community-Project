import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BookMarked,
  Download,
  Edit3,
  FileSpreadsheet,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { CloudSyncAdminPanel } from '../components/CloudSyncAdminPanel';
import { CsvImportModal } from '../components/CsvImportModal';
import { DuplicateAuditPanel } from '../components/DuplicateAuditPanel';
import { EditBookModal } from '../components/EditBookModal';
import { useLibrary, validateDdcNumber } from '../context/LibraryContext';
import {
  BOOK_CATEGORIES,
  BOOK_LANGUAGES,
  BookCategory,
  BookLanguage,
  BookTitle,
  VERIFICATION_STATUSES,
  VerificationStatus,
} from '../types/library';
import { downloadTextFile, generateCatalogueCsv } from '../utils/csvExporter';

export const AdminPage: React.FC = () => {
  const {
    state,
    isDemoAdmin,
    setDemoAdmin,
    addBook,
    updateBookCategory,
    verifyBookCopiesAvailable,
    deleteBook,
    getBookAvailability,
    requestConfirm,
    clearAllData,
    restoreDemoData,
    navigateTo,
    notify,
    updateExchangeStatus,
  } = useLibrary();

  const [importOpen, setImportOpen] = useState(false);
  const [modalEditBook, setModalEditBook] = useState<BookTitle | null>(null);

  // Add New Book Form State
  const [bookNumberInput, setBookNumberInput] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [ddc, setDdc] = useState('');
  const [localShelfLabel, setLocalShelfLabel] = useState('');
  const [category, setCategory] = useState<BookCategory>('Science');
  const [language, setLanguage] = useState<BookLanguage>('English');
  const [publisher, setPublisher] = useState('');
  const [series, setSeries] = useState('');
  const [setName, setSetName] = useState('');
  const [volumeNumber, setVolumeNumber] = useState('');
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>('Verified');
  const [copyCountVerified, setCopyCountVerified] = useState(false);
  const [copiesCount, setCopiesCount] = useState(1);
  const [accessionInput, setAccessionInput] = useState('');
  const [notes, setNotes] = useState('');
  const [adminSearch, setAdminSearch] = useState('');

  const resetForm = () => {
    setBookNumberInput('');
    setTitle('');
    setAuthor('');
    setDdc('');
    setLocalShelfLabel('');
    setCategory('Science');
    setLanguage('English');
    setPublisher('');
    setSeries('');
    setSetName('');
    setVolumeNumber('');
    setVerificationStatus('Verified');
    setCopyCountVerified(false);
    setCopiesCount(1);
    setAccessionInput('');
    setNotes('');
  };

  const handleBookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      notify('error', 'Book title is required.');
      return;
    }

    const ddcCheck = validateDdcNumber(ddc);
    if (!ddcCheck.valid) {
      notify('error', ddcCheck.error || 'Invalid DDC number.');
      return;
    }

    const parsedBookNo = bookNumberInput.trim()
      ? parseInt(bookNumberInput.trim(), 10)
      : undefined;
    if (bookNumberInput.trim() && (Number.isNaN(parsedBookNo) || (parsedBookNo ?? 0) <= 0)) {
      notify('error', 'Book number must be a positive whole number.');
      return;
    }

    const parsedAccessions = accessionInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const created = addBook({
      bookNumber: parsedBookNo,
      title,
      author,
      ddc,
      localShelfLabel,
      category,
      language,
      publisher,
      series,
      setName,
      volumeNumber,
      copyCountVerified,
      initialCopiesCount: copyCountVerified ? Math.max(1, copiesCount) : 0,
      accessionNumbers: parsedAccessions,
      verificationStatus,
      notes,
    });

    if (created) {
      resetForm();
    }
  };

  const handleExport = () => {
    if (state.books.length === 0) {
      notify('error', 'Catalogue is empty. Nothing to export.');
      return;
    }
    const csv = generateCatalogueCsv(state.books, state.copies);
    downloadTextFile('st_dominics_library_catalogue.csv', csv);
    notify('success', 'Catalogue exported to CSV.');
  };

  const pendingExchanges = state.exchanges.filter((e) => e.status === 'Pending');

  const filteredBooks = state.books.filter((b) => {
    const q = adminSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.ddc.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q) ||
      (b.publisher?.toLowerCase().includes(q) ?? false) ||
      (b.series?.toLowerCase().includes(q) ?? false) ||
      (b.volumeNumber?.toLowerCase().includes(q) ?? false) ||
      (b.setName?.toLowerCase().includes(q) ?? false) ||
      (b.bookNumber !== undefined && String(b.bookNumber).includes(q)) ||
      String(b.id).includes(q)
    );
  });

  return (
    <div className="space-y-8">
      {/* Shared Cloud Database Backup, Migration, Verification & Multi-User Staff Roles */}
      <CloudSyncAdminPanel />

      {/* Librarian & Local Preview Access Mechanism */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                isDemoAdmin
                  ? 'bg-[#0D7377] text-white'
                  : 'bg-[#FAF8F4] text-[#0F2342] border border-[#DCD6C8]'
              }`}
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold text-[#0F2342]">
                Librarian &amp; Admin Desk ({isDemoAdmin ? 'Staff Tools Unlocked' : 'Read-Only Preview'})
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                Sign in with an authorized Google Staff account above to sync edits across all
                school computers. For offline/local preview, you can also toggle Demo Admin mode.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDemoAdmin(!isDemoAdmin)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isDemoAdmin
                ? 'border border-[#DCD6C8] bg-white text-[#0F2342] hover:bg-[#FAF8F4]'
                : 'bg-[#0F2342] text-white hover:bg-[#1B365D]'
            }`}
          >
            {isDemoAdmin ? (
              <>
                <Lock className="h-4 w-4" />
                Lock Demo Admin
              </>
            ) : (
              <>
                <Unlock className="h-4 w-4" />
                Enable Demo Admin Access
              </>
            )}
          </button>
        </div>
      </section>

      <DuplicateAuditPanel />

      {!isDemoAdmin ? (
        <section className="rounded-xl border border-dashed border-[#DCD6C8] bg-white p-10 text-center">
          <Lock className="mx-auto mb-3 h-8 w-8 text-slate-400" />
          <h3 className="font-serif text-xl font-bold text-[#0F2342]">
            Enable Demo Admin Access to Modify Catalogue Records
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
            Click &ldquo;Enable Demo Admin Access&rdquo; above to add, edit, or delete books,
            import CSV working lists, or manage categories during the demonstration.
          </p>
          <button
            type="button"
            onClick={() => setDemoAdmin(true)}
            className="mt-5 rounded-lg bg-[#0D7377] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0A5C60]"
          >
            Enable Demo Admin Access
          </button>
        </section>
      ) : (
        <>
          {/* Admin Quick Shortcuts & Import/Export */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="flex items-center gap-3 rounded-xl border border-[#E6E1D6] bg-white p-4 text-left transition-colors hover:border-[#0D7377]"
            >
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-[#0D7377]" />
              <div>
                <p className="text-sm font-semibold text-[#0F2342]">Import CSV / Table</p>
                <p className="text-xs text-slate-500">Deduplicate &amp; exclude blanks</p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleExport}
              className="flex items-center gap-3 rounded-xl border border-[#E6E1D6] bg-white p-4 text-left transition-colors hover:border-[#0D7377]"
            >
              <Download className="h-5 w-5 shrink-0 text-[#0D7377]" />
              <div>
                <p className="text-sm font-semibold text-[#0F2342]">Export Catalogue CSV</p>
                <p className="text-xs text-slate-500">{state.books.length} unique titles</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('issue-return')}
              className="flex items-center gap-3 rounded-xl border border-[#E6E1D6] bg-white p-4 text-left transition-colors hover:border-[#0D7377]"
            >
              <BookMarked className="h-5 w-5 shrink-0 text-[#0F2342]" />
              <div>
                <p className="text-sm font-semibold text-[#0F2342]">Issue &amp; Return Desk</p>
                <p className="text-xs text-slate-500">
                  {state.transactions.filter((t) => t.status === 'Issued').length} active loans
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('students')}
              className="flex items-center gap-3 rounded-xl border border-[#E6E1D6] bg-white p-4 text-left transition-colors hover:border-[#0D7377]"
            >
              <Users className="h-5 w-5 shrink-0 text-[#0F2342]" />
              <div>
                <p className="text-sm font-semibold text-[#0F2342]">Manage Members</p>
                <p className="text-xs text-slate-500">{state.students.length} registered</p>
              </div>
            </button>
          </section>

          {/* Add Book Form */}
          <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="h-5 w-5 text-[#0D7377]" />
                <h3 className="font-serif text-lg font-bold text-[#0F2342]">
                  Add New Book Title
                </h3>
              </div>
            </div>

            <form onSubmit={handleBookSubmit} className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <div className="md:col-span-2">
                <label htmlFor="adm-title" className="mb-1 block text-xs font-medium text-slate-700">
                  Book Title *
                </label>
                <input
                  id="adm-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Exact title from school register"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adm-cat" className="mb-1 block text-xs font-medium text-slate-700">
                  Category *
                </label>
                <select
                  id="adm-cat"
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

              <div>
                <label htmlFor="adm-author" className="mb-1 block text-xs font-medium text-slate-700">
                  Author (leave blank if unknown)
                </label>
                <input
                  id="adm-author"
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Leave blank if not in register"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adm-ddc" className="mb-1 block text-xs font-medium text-slate-700">
                  DDC Number (leave blank if unknown)
                </label>
                <input
                  id="adm-ddc"
                  type="text"
                  value={ddc}
                  onChange={(e) => setDdc(e.target.value)}
                  placeholder="e.g. 530 or 894.814"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adm-lang" className="mb-1 block text-xs font-medium text-slate-700">
                  Language
                </label>
                <select
                  id="adm-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as BookLanguage)}
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                >
                  {BOOK_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="adm-book-no" className="mb-1 block text-xs font-medium text-slate-700">
                  Book Number (Optional)
                </label>
                <input
                  id="adm-book-no"
                  type="number"
                  min={1}
                  value={bookNumberInput}
                  onChange={(e) => setBookNumberInput(e.target.value)}
                  placeholder="e.g. 136"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adm-publisher" className="mb-1 block text-xs font-medium text-slate-700">
                  Publisher (Optional)
                </label>
                <input
                  id="adm-publisher"
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  placeholder="e.g. Pearson Longman"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adm-series" className="mb-1 block text-xs font-medium text-slate-700">
                  Series (Optional)
                </label>
                <input
                  id="adm-series"
                  type="text"
                  value={series}
                  onChange={(e) => setSeries(e.target.value)}
                  placeholder="e.g. Know About Science"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adm-set" className="mb-1 block text-xs font-medium text-slate-700">
                  Set / Encyclopedia Name (Optional)
                </label>
                <input
                  id="adm-set"
                  type="text"
                  value={setName}
                  onChange={(e) => setSetName(e.target.value)}
                  placeholder="e.g. Scholastic Encyclopedia"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adm-vol" className="mb-1 block text-xs font-medium text-slate-700">
                  Volume Number (Optional)
                </label>
                <input
                  id="adm-vol"
                  type="text"
                  value={volumeNumber}
                  onChange={(e) => setVolumeNumber(e.target.value)}
                  placeholder="e.g. Vol 4"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adm-shelf" className="mb-1 block text-xs font-medium text-slate-700">
                  Local Shelf Label (Optional)
                </label>
                <input
                  id="adm-shelf"
                  type="text"
                  value={localShelfLabel}
                  onChange={(e) => setLocalShelfLabel(e.target.value)}
                  placeholder="e.g. 030 RIC"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adm-verif" className="mb-1 block text-xs font-medium text-slate-700">
                  Verification Status
                </label>
                <select
                  id="adm-verif"
                  value={verificationStatus}
                  onChange={(e) =>
                    setVerificationStatus(e.target.value as VerificationStatus)
                  }
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                >
                  {VERIFICATION_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 lg:col-span-3 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-4 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-[#0F2342]">
                    <input
                      type="checkbox"
                      checked={copyCountVerified}
                      onChange={(e) => setCopyCountVerified(e.target.checked)}
                      className="h-4 w-4 accent-[#0D7377]"
                    />
                    <span>
                      Physical copy count is verified (uncheck if unknown — book will be marked
                      &ldquo;Availability not verified&rdquo;)
                    </span>
                  </label>

                  {copyCountVerified && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="adm-copies" className="mb-1 block text-xs text-slate-600">
                          Number of Verified Copies
                        </label>
                        <input
                          id="adm-copies"
                          type="number"
                          min={1}
                          max={50}
                          value={copiesCount}
                          onChange={(e) =>
                            setCopiesCount(Math.max(1, parseInt(e.target.value || '1', 10)))
                          }
                          className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm focus:border-[#0D7377] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="adm-acc" className="mb-1 block text-xs text-slate-600">
                          Original Accession No(s), comma-separated (optional)
                        </label>
                        <input
                          id="adm-acc"
                          type="text"
                          value={accessionInput}
                          onChange={(e) => setAccessionInput(e.target.value)}
                          placeholder="e.g. 1204, 1205"
                          className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm focus:border-[#0D7377] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

              <div className="md:col-span-2 lg:col-span-3">
                <label htmlFor="adm-notes" className="mb-1 block text-xs font-medium text-slate-700">
                  Notes (Optional)
                </label>
                <input
                  id="adm-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Register page reference or verification note"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2 lg:col-span-3 flex justify-end gap-3">
                <button
                  type="submit"
                  className="rounded-lg bg-[#0D7377] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0A5C60]"
                >
                  Add Book to Catalogue
                </button>
              </div>
            </form>
          </section>

          {/* Pending Exchange Review Quick Queue */}
          {pendingExchanges.length > 0 && (
            <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="h-4 w-4 text-[#0D7377]" />
                  <h3 className="font-serif text-lg font-bold text-[#0F2342]">
                    Pending Exchange &amp; Donation Reviews ({pendingExchanges.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('exchange')}
                  className="text-xs font-medium text-[#0D7377] hover:underline"
                >
                  Open full Exchange Hub →
                </button>
              </div>
              <div className="divide-y divide-[#EFECE4]">
                {pendingExchanges.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#0F2342]">{req.bookTitle}</p>
                      <p className="text-xs text-slate-500">
                        {req.type} by {req.contributorName} ({req.contributorGrade}) · Condition:{' '}
                        {req.condition}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateExchangeStatus(req.id, 'Approved')}
                        className="rounded-md bg-[#0D7377] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A5C60]"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          requestConfirm({
                            title: 'Reject exchange request?',
                            message: `Reject "${req.bookTitle}" submitted by ${req.contributorName}?`,
                            confirmLabel: 'Reject',
                            destructive: true,
                            onConfirm: () => updateExchangeStatus(req.id, 'Rejected'),
                          })
                        }
                        className="rounded-md border border-[#F2C4C4] bg-[#FEF4F4] px-3 py-1.5 text-xs font-medium text-[#B91C1C]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Manage Existing Book Records */}
          <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 space-y-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <h3 className="font-serif text-lg font-bold text-[#0F2342]">
                Manage Catalogue &amp; Categories ({state.books.length})
              </h3>
              <input
                type="search"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder="Filter titles..."
                className="w-full sm:w-64 rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] px-3 py-1.5 text-xs focus:border-[#0D7377] focus:bg-white focus:outline-none"
              />
            </div>

            {filteredBooks.length === 0 ? (
              <p className="text-xs text-slate-500">No books match your filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">ID</th>
                      <th className="px-3 py-2.5">Title</th>
                      <th className="px-3 py-2.5">Category</th>
                      <th className="px-3 py-2.5">Copies</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {filteredBooks.map((b) => {
                      const av = getBookAvailability(b.id);
                      return (
                        <tr key={b.id}>
                          <td className="px-3 py-2.5 font-mono text-slate-500">
                            {b.bookNumber ? `No. ${b.bookNumber}` : `#${b.id}`}
                            {b.bookNumber && (
                              <span className="block text-[10px] text-slate-400">#{b.id}</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => navigateTo('book-details', { bookId: b.id })}
                              className="font-semibold text-[#0F2342] hover:text-[#0D7377] text-left"
                            >
                              {b.title}
                            </button>
                            <p className="text-[11px] text-slate-500">
                              {b.author || 'Author to be confirmed'} · DDC:{' '}
                              {b.ddc || 'To be confirmed'}
                              {b.publisher ? ` · ${b.publisher}` : ''}
                              {b.series ? ` · ${b.series}` : ''}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <select
                              aria-label={`Edit category for ${b.title}`}
                              value={b.category}
                              onChange={(e) =>
                                updateBookCategory(b.id, e.target.value as BookCategory)
                              }
                              className="rounded border border-[#DCD6C8] bg-white px-2 py-1 text-xs"
                            >
                              {BOOK_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums">
                            {av.totalCopies !== null ? (
                              `${av.availableCopies}/${av.totalCopies}`
                            ) : (
                              <button
                                type="button"
                                onClick={() => verifyBookCopiesAvailable(b.id)}
                                className="font-sans text-[11px] font-medium text-[#0D7377] hover:underline"
                              >
                                Verify shelf
                              </button>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setModalEditBook(b)}
                              className="mr-3 inline-flex items-center gap-1 font-medium text-[#0D7377] hover:underline"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                requestConfirm({
                                  title: 'Delete book record?',
                                  message: `Permanently delete "${b.title}" (Book #${b.id}) and its physical copy records?`,
                                  confirmLabel: 'Delete Book',
                                  destructive: true,
                                  onConfirm: () => deleteBook(b.id),
                                })
                              }
                              className="inline-flex items-center gap-1 font-medium text-[#B91C1C] hover:underline"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* LocalStorage Dataset Management */}
          <section className="rounded-xl border border-[#E6E1D6] bg-white p-6">
            <h3 className="font-serif text-lg font-bold text-[#0F2342]">
              Catalogue &amp; Local Storage Data Controls
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Clear browser LocalStorage to start with a blank catalogue, or restore the complete
              verified St. Dominic&apos;s school shelf dataset.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  requestConfirm({
                    title: 'Clear all data for empty catalogue?',
                    message:
                      'This removes all saved records from LocalStorage so you can start with an empty catalogue.',
                    confirmLabel: 'Clear All Data',
                    destructive: true,
                    onConfirm: clearAllData,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F2C4C4] bg-[#FEF4F4] px-4 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FDE8E8]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All Data (Start Empty Catalogue)
              </button>

              <button
                type="button"
                onClick={() =>
                  requestConfirm({
                    title: "Restore St. Dominic's verified school catalogue?",
                    message:
                      "This will replace your current browser LocalStorage data with all verified school shelf records.",
                    confirmLabel: 'Restore Verified Catalogue',
                    destructive: false,
                    onConfirm: restoreDemoData,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-4 py-2 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore Verified School Catalogue
              </button>
            </div>
          </section>
        </>
      )}

      <CsvImportModal isOpen={importOpen} onClose={() => setImportOpen(false)} />
      <EditBookModal book={modalEditBook} onClose={() => setModalEditBook(null)} />
    </div>
  );
};
