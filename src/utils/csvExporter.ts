import { buildPhysicalInspectionPlan } from '../constants/bibliographicResearch';
import { isDuplicatePairPendingVerification } from '../services/duplicateAuditService';
import { BookTitle, DuplicateReviewPair, PhysicalCopy } from '../types/library';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function isBookIncompleteTitle(book: BookTitle): boolean {
  if (book.hasIncompleteTitle === false) return false;
  return (
    Boolean(book.hasIncompleteTitle) ||
    book.title.includes('...') ||
    /unreadable title/i.test(book.title) ||
    book.verificationStatus === 'Title to be confirmed'
  );
}

export function isBookAwaitingPhysicalCheck(book: BookTitle): boolean {
  return (
    Boolean(book.requiresPhysicalInspection) ||
    book.verificationStatus === 'Needs physical book check' ||
    isBookIncompleteTitle(book)
  );
}

export function generateCatalogueCsv(
  books: BookTitle[],
  copies: PhysicalCopy[]
): string {
  const headers = [
    'Book ID',
    'Book No',
    'Accession Numbers',
    'Book Title',
    'Original Register Title',
    'Author',
    'Co-Authors',
    'Editor',
    'Illustrator',
    'Translator',
    'DDC Number',
    'Previous DDC',
    'Recommended DDC',
    'DDC Verification Status',
    'Local Shelf Label',
    'Category',
    'Language',
    'Publisher',
    'Series',
    'ISBN',
    'Edition',
    'Publication Year',
    'Set Name',
    'Volume',
    'Source Entries Count',
    'Verified Physical Copies',
    'Available Copies',
    'Issued Copies',
    'Availability Status',
    'Author Verification Status',
    'Verification Status',
    'Incomplete Title',
    'Requires Physical Check',
    'Physical Check Missing Info',
    'Physical Check Action',
    'Physical Check Pages Needed',
    'Research Date',
    'Research Confidence',
    'Source Citations',
    'Research Notes',
    'Added Date',
    'Notes',
  ];

  const rows = books.map((book) => {
    const bookCopies = copies.filter((c) => c.bookId === book.id);
    const accessions = bookCopies
      .map((c) => c.accessionNumber)
      .filter(Boolean)
      .join('; ');
    const available = bookCopies.filter((c) => c.status === 'Available').length;
    const issued = bookCopies.filter((c) => c.status === 'Issued').length;

    let availabilityStatus = 'Availability not verified';
    if (book.copyCountVerified) {
      availabilityStatus =
        available > 0
          ? 'Available'
          : issued > 0
          ? 'All Copies Issued'
          : 'Unavailable';
    }

    const citationsText = (book.researchCitations || [])
      .map((c) => `${c.sourceName} (${c.confidence}, ${c.researchDate}): ${c.sourceUrl} — ${c.confirmedInfo}`)
      .join(' | ');

    const awaitingCheck = isBookAwaitingPhysicalCheck(book);
    const inspectionPlan = awaitingCheck ? buildPhysicalInspectionPlan(book) : null;

    return [
      book.id,
      book.bookNumber ?? '',
      accessions || 'Not available',
      book.title,
      book.originalRegisterTitle || '',
      book.author || 'Unidentified',
      book.coAuthors || '',
      book.editor || '',
      book.illustrator || '',
      book.translator || '',
      book.ddc || '',
      book.previousDdc || '',
      book.recommendedDdc || '',
      book.ddcVerificationStatus || 'Needs verification',
      book.localShelfLabel || '',
      book.category,
      book.language,
      book.publisher || '',
      book.series || '',
      book.isbn || '',
      book.edition || '',
      book.publicationYear || '',
      book.setName || '',
      book.volumeNumber || '',
      book.sourceEntriesCount,
      book.copyCountVerified ? bookCopies.length : 'Copy count needs verification',
      book.copyCountVerified ? available : 'Not verified',
      book.copyCountVerified ? issued : 'Not verified',
      availabilityStatus,
      book.authorVerificationStatus || (book.author ? 'Probable' : 'Unidentified'),
      book.verificationStatus,
      isBookIncompleteTitle(book) ? 'Yes' : 'No',
      awaitingCheck ? 'Yes' : 'No',
      inspectionPlan ? inspectionPlan.missingInfo : '',
      inspectionPlan ? inspectionPlan.exactCheckRequired : '',
      inspectionPlan ? inspectionPlan.requiredPages : '',
      book.researchDate || '',
      book.researchConfidence || 'Unverified',
      citationsText,
      book.researchNotes || '',
      book.addedAt,
      book.notes || '',
    ].map(escapeCsvCell);
  });

  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function formatBookAccessionNumbers(
  bookId: number,
  copies: PhysicalCopy[]
): string {
  const accessions = copies
    .filter((c) => c.bookId === bookId)
    .map((c) => c.accessionNumber.trim())
    .filter(Boolean);
  return accessions.length > 0 ? accessions.join('; ') : 'Not available';
}

export function generatePhysicalInspectionChecklistCsv(
  books: BookTitle[],
  copies: PhysicalCopy[] = []
): string {
  const headers = [
    'Book No.',
    'Catalogue ID',
    'Accession Number(s)',
    'Current Title',
    'Original Register Title',
    'Current Author',
    'Current DDC',
    'Category',
    'Language',
    'Source Shelf Section',
    'Missing Information',
    'Exact Check Needed',
    'Pages / Proof Needed',
  ];

  const checklistBooks = books
    .filter(isBookAwaitingPhysicalCheck)
    .sort((a, b) => {
      if (a.bookNumber !== undefined && b.bookNumber !== undefined) {
        return a.bookNumber - b.bookNumber;
      }
      if (a.bookNumber !== undefined) return -1;
      if (b.bookNumber !== undefined) return 1;
      return a.id - b.id;
    });

  const rows = checklistBooks.map((book) => {
    const plan = buildPhysicalInspectionPlan(book);
    return [
      book.bookNumber ?? '',
      book.id,
      formatBookAccessionNumbers(book.id, copies),
      book.title,
      book.originalRegisterTitle || '',
      book.author || 'Author to be confirmed',
      book.ddc || 'Blank',
      book.category,
      book.language,
      book.sourceSection || '',
      plan.missingInfo,
      plan.exactCheckRequired,
      plan.requiredPages,
    ].map(escapeCsvCell);
  });

  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function generateDuplicateVerificationChecklistCsv(
  books: BookTitle[],
  copies: PhysicalCopy[],
  pairs: DuplicateReviewPair[]
): string {
  const headers = [
    'Pair ID',
    'Verification Status',
    'Match Type',
    'Record A (Book No. / ID)',
    'Record A Title',
    'Record A Author',
    'Record A ISBN',
    'Record A Accession Number(s)',
    'Record A Shelf Section',
    'Record B (Book No. / ID)',
    'Record B Title',
    'Record B Author',
    'Record B ISBN',
    'Record B Accession Number(s)',
    'Record B Shelf Section',
    'Physical Shelf Check Needed',
  ];

  const pendingPairs = pairs.filter(isDuplicatePairPendingVerification);
  const rows = pendingPairs
    .map((pair) => {
      const bookA = books.find((b) => b.id === pair.primaryBookId);
      const bookB = books.find((b) => b.id === pair.candidateBookId);
      if (!bookA || !bookB) return null;
      return [
        pair.id,
        pair.status === 'Pending' ? 'Awaiting Physical Verification' : pair.status,
        pair.matchType,
        bookA.bookNumber ? `Book No. ${bookA.bookNumber} (#${bookA.id})` : `#${bookA.id}`,
        bookA.title,
        bookA.author || 'Author to be confirmed',
        bookA.isbn || 'Not recorded',
        formatBookAccessionNumbers(bookA.id, copies),
        bookA.sourceSection || 'Main Register',
        bookB.bookNumber ? `Book No. ${bookB.bookNumber} (#${bookB.id})` : `#${bookB.id}`,
        bookB.title,
        bookB.author || 'Author to be confirmed',
        bookB.isbn || 'Not recorded',
        formatBookAccessionNumbers(bookB.id, copies),
        bookB.sourceSection || 'Main Register',
        pair.reason,
      ].map(escapeCsvCell);
    })
    .filter((r): r is string[] => r !== null);

  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/csv;charset=utf-8;'): void {
  const blob = new Blob(['\uFEFF' + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
