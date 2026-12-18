import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, Pencil, RefreshCw, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  EditBookDetailsPayload,
  useLibrary,
  validateDdcNumber,
} from '../context/LibraryContext';
import {
  AuthorVerificationStatus,
  BOOK_CATEGORIES,
  BOOK_LANGUAGES,
  BookCategory,
  BookLanguage,
  BookTitle,
  DdcVerificationStatus,
  EditConflictInfo,
  VERIFICATION_STATUSES,
  VerificationStatus,
} from '../types/library';

interface EditBookModalProps {
  book: BookTitle | null;
  onClose: () => void;
}

const AUTHOR_VERIFICATION_OPTIONS: AuthorVerificationStatus[] = [
  'Verified',
  'Probable',
  'Needs physical book check',
  'Unidentified',
];

const DDC_VERIFICATION_OPTIONS: DdcVerificationStatus[] = [
  'Verified',
  'Correction Recommended',
  'Needs verification',
];

export const EditBookModal: React.FC<EditBookModalProps> = ({ book, onClose }) => {
  const { isStaff } = useAuth();
  const { state, getBookAvailability, editBookDetails, saveBookDetailsCloudAsync } = useLibrary();

  const [title, setTitle] = useState('');
  const [titleKannada, setTitleKannada] = useState('');
  const [author, setAuthor] = useState('');
  const [authorKannada, setAuthorKannada] = useState('');
  const [coAuthors, setCoAuthors] = useState('');
  const [editor, setEditor] = useState('');
  const [illustrator, setIllustrator] = useState('');
  const [translator, setTranslator] = useState('');
  const [ddc, setDdc] = useState('');
  const [localShelfLabel, setLocalShelfLabel] = useState('');
  const [category, setCategory] = useState<BookCategory>('Science');
  const [language, setLanguage] = useState<BookLanguage>('English');
  const [volumeNumber, setVolumeNumber] = useState('');
  const [setName, setSetName] = useState('');
  const [publisher, setPublisher] = useState('');
  const [series, setSeries] = useState('');
  const [isbn, setIsbn] = useState('');
  const [edition, setEdition] = useState('');
  const [publicationYear, setPublicationYear] = useState('');
  const [accessionNumbersInput, setAccessionNumbersInput] = useState('');
  const [availabilityStatus, setAvailabilityStatus] = useState<
    'Available' | 'Unavailable' | 'Availability not verified'
  >('Availability not verified');
  const [physicalCopiesCount, setPhysicalCopiesCount] = useState<number>(1);
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>('Needs physical book check');
  const [authorVerificationStatus, setAuthorVerificationStatus] =
    useState<AuthorVerificationStatus>('Unidentified');
  const [ddcVerificationStatus, setDdcVerificationStatus] =
    useState<DdcVerificationStatus>('Needs verification');
  const [researchNotes, setResearchNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [loadedVersion, setLoadedVersion] = useState<number>(1);
  const [isSaving, setIsSaving] = useState(false);
  const [conflict, setConflict] = useState<EditConflictInfo<BookTitle> | null>(null);

  const bookCopies = useMemo(() => {
    if (!book) return [];
    return state.copies.filter((c) => c.bookId === book.id);
  }, [book, state.copies]);

  const issuedCount = useMemo(
    () => bookCopies.filter((c) => c.status === 'Issued').length,
    [bookCopies]
  );

  const populateFromBook = (targetBook: BookTitle) => {
    const avail = getBookAvailability(targetBook.id);
    setTitle(targetBook.title);
    setTitleKannada(targetBook.titleKannada || '');
    setAuthor(targetBook.author);
    setAuthorKannada(targetBook.authorKannada || '');
    setCoAuthors(targetBook.coAuthors || '');
    setEditor(targetBook.editor || '');
    setIllustrator(targetBook.illustrator || '');
    setTranslator(targetBook.translator || '');
    setDdc(targetBook.ddc);
    setLocalShelfLabel(targetBook.localShelfLabel || '');
    setCategory(targetBook.category);
    setLanguage(targetBook.language);
    setVolumeNumber(targetBook.volumeNumber || '');
    setSetName(targetBook.setName || '');
    setPublisher(targetBook.publisher || '');
    setSeries(targetBook.series || '');
    setIsbn(targetBook.isbn || '');
    setEdition(targetBook.edition || '');
    setPublicationYear(targetBook.publicationYear || '');
    setAccessionNumbersInput(avail.accessionNumbers.join(', '));
    setVerificationStatus(targetBook.verificationStatus);
    setAuthorVerificationStatus(
      targetBook.authorVerificationStatus ||
        (targetBook.author && targetBook.author !== 'Author to be confirmed'
          ? 'Probable'
          : 'Unidentified')
    );
    setDdcVerificationStatus(
      targetBook.ddcVerificationStatus || (targetBook.ddc ? 'Verified' : 'Needs verification')
    );
    setResearchNotes(targetBook.researchNotes || '');
    setNotes(targetBook.notes || '');
    setLoadedVersion(targetBook.version ?? 1);
    setConflict(null);
    setFormError(null);

    if (!targetBook.copyCountVerified) {
      setAvailabilityStatus('Availability not verified');
      setPhysicalCopiesCount(Math.max(1, bookCopies.length || targetBook.sourceEntriesCount || 1));
    } else if (avail.availableCopies > 0 || avail.issuedCopies > 0) {
      setAvailabilityStatus('Available');
      setPhysicalCopiesCount(Math.max(1, bookCopies.length));
    } else {
      setAvailabilityStatus('Unavailable');
      setPhysicalCopiesCount(bookCopies.length);
    }
  };

  useEffect(() => {
    if (!book) return;
    populateFromBook(book);
  }, [book, bookCopies.length, getBookAvailability]);

  useEffect(() => {
    if (!book) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [book, onClose]);

  if (!book) return null;

  const ddcValidation = validateDdcNumber(ddc);

  const handleAvailabilityChange = (
    nextStatus: 'Available' | 'Unavailable' | 'Availability not verified'
  ) => {
    setAvailabilityStatus(nextStatus);
    if (nextStatus === 'Available' && physicalCopiesCount < Math.max(1, issuedCount)) {
      setPhysicalCopiesCount(Math.max(1, issuedCount));
    }
  };

  const saveWithOptions = async (forceOverwrite: boolean) => {
    if (!book || isSaving) return;
    setFormError(null);

    const payload: EditBookDetailsPayload = {
      title,
      titleKannada: titleKannada.trim() || undefined,
      author,
      authorKannada: authorKannada.trim() || undefined,
      coAuthors,
      editor,
      illustrator,
      translator,
      ddc,
      category,
      language,
      publisher,
      series,
      isbn,
      edition,
      publicationYear,
      volumeNumber,
      setName,
      localShelfLabel,
      accessionNumbersInput,
      physicalCopiesCount:
        availabilityStatus === 'Availability not verified' ? null : physicalCopiesCount,
      availabilityStatus,
      verificationStatus,
      authorVerificationStatus,
      ddcVerificationStatus,
      researchNotes,
      notes,
      expectedVersion: loadedVersion,
      forceOverwrite,
    };

    if (isStaff) {
      setIsSaving(true);
      try {
        const result = await saveBookDetailsCloudAsync(book.id, payload);
        if (result.conflict) {
          setConflict(result.conflict);
          return;
        }
        if (!result.ok) {
          setFormError(result.error || 'Could not save changes to the shared cloud database.');
          return;
        }
        onClose();
      } finally {
        setIsSaving(false);
      }
      return;
    }

    const result = editBookDetails(book.id, payload);
    if (!result.ok) {
      setFormError(result.error || 'Could not save changes.');
      return;
    }
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void saveWithOptions(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2342]/45 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-book-modal-title"
    >
      <div className="my-8 w-full max-w-3xl overflow-hidden rounded-xl border border-[#DCD6C8] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E1D6] bg-[#FAF8F4] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0D7377] text-white">
              <Pencil className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="edit-book-modal-title"
                className="font-serif text-lg font-bold text-[#0F2342]"
              >
                Edit Book Details
              </h3>
              <p className="text-xs text-slate-500">
                Correct bibliographic fields, contributors, DDC number, ISBN, or copy status
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-[#EFECE4] hover:text-[#0F2342]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[78vh] overflow-y-auto p-6 space-y-5">
          {conflict && (
            <div className="rounded-lg border border-[#F59E0B] bg-[#FFFBEB] p-4 text-xs text-[#92400E] space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                <div>
                  <p className="font-bold text-[#78350F]">
                    Concurrent Edit Detected (Server v{conflict.serverVersion} vs. Your v
                    {conflict.clientVersion})
                  </p>
                  <p className="mt-0.5">
                    <strong>{conflict.updatedByName}</strong> updated this book at{' '}
                    {new Date(conflict.updatedAt).toLocaleString()} while you were editing. Reload
                    their latest version so you do not overwrite their work, or force-save your
                    changes.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <button
                  type="button"
                  onClick={() => populateFromBook(conflict.serverRecord)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2342] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#19355F]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reload Latest Version
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void saveWithOptions(true)}
                  className="rounded-md border border-[#D97706] bg-white px-3 py-1.5 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                >
                  Force Save My Changes
                </button>
              </div>
            </div>
          )}

          {formError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#F2C4C4] bg-[#FEF4F4] px-4 py-3 text-xs text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Read-Only Book ID & Accession No */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="edit-book-id"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Book ID (Read-only)
              </label>
              <input
                id="edit-book-id"
                type="text"
                readOnly
                value={
                  book.bookNumber !== undefined
                    ? `Book No. ${book.bookNumber} (ID #${book.id})`
                    : `#${book.id}`
                }
                className="w-full rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-3 py-2 font-mono text-sm font-semibold text-[#0F2342] cursor-not-allowed"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="edit-accession"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Original Accession Number(s)
              </label>
              <input
                id="edit-accession"
                type="text"
                value={accessionNumbersInput}
                onChange={(e) => setAccessionNumbersInput(e.target.value)}
                placeholder="e.g. 1204, 1205 (comma-separated, leave blank if unnumbered)"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>
          </div>

          {/* Title, Primary Author & DDC */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="edit-title"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Book Title *
              </label>
              <input
                id="edit-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Exact book title"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-title-kannada"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Kannada Title (ಕನ್ನಡ ಶೀರ್ಷಿಕೆ · Optional)
              </label>
              <input
                id="edit-title-kannada"
                type="text"
                value={titleKannada}
                onChange={(e) => setTitleKannada(e.target.value)}
                placeholder="ಉದಾ: ವಿಜ್ಞಾನ ಜಗತ್ತು"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-author-kannada"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Kannada Author (ಕನ್ನಡ ಲೇಖಕರು · Optional)
              </label>
              <input
                id="edit-author-kannada"
                type="text"
                value={authorKannada}
                onChange={(e) => setAuthorKannada(e.target.value)}
                placeholder="ಉದಾ: ಕುವೆಂಪು"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-author"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Primary Author
              </label>
              <input
                id="edit-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Leave blank if unknown"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-ddc"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                DDC Classification Number
              </label>
              <input
                id="edit-ddc"
                type="text"
                value={ddc}
                onChange={(e) => setDdc(e.target.value)}
                placeholder="e.g. 030, 610.3, 894.814"
                className={`w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-[#102036] focus:outline-none ${
                  ddcValidation.valid
                    ? 'border-[#DCD6C8] focus:border-[#0D7377]'
                    : 'border-[#B91C1C] focus:border-[#B91C1C]'
                }`}
              />
              {!ddcValidation.valid ? (
                <p className="mt-1 text-[11px] text-[#B91C1C]">{ddcValidation.error}</p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-500">
                  {book.previousDdc
                    ? `Previous DDC preserved: ${book.previousDdc}. `
                    : ''}
                  {book.recommendedDdc ? `Recommended: ${book.recommendedDdc}.` : 'Unlocked for corrections.'}
                </p>
              )}
            </div>
          </div>

          {/* Additional Contributors */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="edit-coauthors"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Co-Author(s)
              </label>
              <input
                id="edit-coauthors"
                type="text"
                value={coAuthors}
                onChange={(e) => setCoAuthors(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-editor"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Editor
              </label>
              <input
                id="edit-editor"
                type="text"
                value={editor}
                onChange={(e) => setEditor(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-illustrator"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Illustrator
              </label>
              <input
                id="edit-illustrator"
                type="text"
                value={illustrator}
                onChange={(e) => setIllustrator(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-translator"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Translator
              </label>
              <input
                id="edit-translator"
                type="text"
                value={translator}
                onChange={(e) => setTranslator(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>
          </div>

          {/* Category, Language & Local Shelf Label */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="edit-category"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Category
              </label>
              <select
                id="edit-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as BookCategory)}
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              >
                {BOOK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-language"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Language
              </label>
              <select
                id="edit-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as BookLanguage)}
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              >
                {BOOK_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-shelf-label"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Local Shelf Label (Optional)
              </label>
              <input
                id="edit-shelf-label"
                type="text"
                value={localShelfLabel}
                onChange={(e) => setLocalShelfLabel(e.target.value)}
                placeholder="e.g. 030 RIC"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>
          </div>

          {/* Publisher, Series, ISBN, Edition & Year */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-publisher"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Publisher
              </label>
              <input
                id="edit-publisher"
                type="text"
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder="e.g. Pearson Longman, Kingfisher, TERI Press"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-series"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Series
              </label>
              <input
                id="edit-series"
                type="text"
                value={series}
                onChange={(e) => setSeries(e.target.value)}
                placeholder="e.g. Sci-Hi, I Wonder Why, My World of Science"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="edit-isbn"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                ISBN (10 or 13)
              </label>
              <input
                id="edit-isbn"
                type="text"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="e.g. 9781410933775"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-edition"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Edition
              </label>
              <input
                id="edit-edition"
                type="text"
                value={edition}
                onChange={(e) => setEdition(e.target.value)}
                placeholder="e.g. Revised ed., Indian reprint"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-pub-year"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Publication Year
              </label>
              <input
                id="edit-pub-year"
                type="text"
                value={publicationYear}
                onChange={(e) => setPublicationYear(e.target.value)}
                placeholder="e.g. 2009"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>
          </div>

          {/* Volume Number & Parent Set */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-set-name"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Parent Encyclopedia / Set Name
              </label>
              <input
                id="edit-set-name"
                type="text"
                value={setName}
                onChange={(e) => setSetName(e.target.value)}
                placeholder="Leave blank if standalone title"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-volume-number"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Volume Number
              </label>
              <input
                id="edit-volume-number"
                type="text"
                value={volumeNumber}
                onChange={(e) => setVolumeNumber(e.target.value)}
                placeholder="e.g. Vol 4 or Volume 1"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>
          </div>

          {/* Copies, Availability Status & Verification Statuses */}
          <div className="rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="edit-availability"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Availability Status
                </label>
                <select
                  id="edit-availability"
                  value={availabilityStatus}
                  onChange={(e) =>
                    handleAvailabilityChange(
                      e.target.value as
                        | 'Available'
                        | 'Unavailable'
                        | 'Availability not verified'
                    )
                  }
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                >
                  <option value="Availability not verified">Availability not verified</option>
                  <option value="Available">Available</option>
                  <option value="Unavailable">Unavailable / Missing / Repair</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-copies-count"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Physical Copies
                </label>
                <input
                  id="edit-copies-count"
                  type="number"
                  min={issuedCount}
                  max={200}
                  disabled={availabilityStatus === 'Availability not verified'}
                  value={
                    availabilityStatus === 'Availability not verified'
                      ? ''
                      : physicalCopiesCount
                  }
                  placeholder="Not verified"
                  onChange={(e) =>
                    setPhysicalCopiesCount(Math.max(0, parseInt(e.target.value || '0', 10)))
                  }
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-xs text-[#102036] disabled:bg-slate-100 disabled:text-slate-400 focus:border-[#0D7377] focus:outline-none"
                />
                {issuedCount > 0 && (
                  <p className="mt-1 text-[11px] text-[#B45309]">
                    {issuedCount} issued (preserved).
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="edit-author-verification"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Author Status
                </label>
                <select
                  id="edit-author-verification"
                  value={authorVerificationStatus}
                  onChange={(e) =>
                    setAuthorVerificationStatus(e.target.value as AuthorVerificationStatus)
                  }
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                >
                  {AUTHOR_VERIFICATION_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-ddc-verification"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  DDC Status
                </label>
                <select
                  id="edit-ddc-verification"
                  value={ddcVerificationStatus}
                  onChange={(e) =>
                    setDdcVerificationStatus(e.target.value as DdcVerificationStatus)
                  }
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                >
                  {DDC_VERIFICATION_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-verification"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Overall Verification Status
                </label>
                <select
                  id="edit-verification"
                  value={verificationStatus}
                  onChange={(e) =>
                    setVerificationStatus(e.target.value as VerificationStatus)
                  }
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                >
                  {VERIFICATION_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-notes"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Register / Correction Notes
                </label>
                <input
                  id="edit-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Shelf verification note or edition detail"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-research-notes"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Bibliographic Research Notes
              </label>
              <input
                id="edit-research-notes"
                type="text"
                value={researchNotes}
                onChange={(e) => setResearchNotes(e.target.value)}
                placeholder="Verified source details, title discrepancies, or shelf check instructions"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-xs text-[#102036] focus:border-[#0D7377] focus:outline-none"
              />
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 border-t border-[#EFECE4] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#DCD6C8] bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-[#FAF8F4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!ddcValidation.valid || isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7377] px-5 py-2 text-sm font-medium text-white hover:bg-[#0A5C60] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
