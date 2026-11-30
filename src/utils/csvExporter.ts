import { BookTitle, PhysicalCopy } from '../types/library';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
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

    return [
      book.id,
      book.bookNumber ?? '',
      accessions || 'Not available',
      book.title,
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
      book.hasIncompleteTitle ? 'Yes' : 'No',
      book.requiresPhysicalInspection ? 'Yes' : 'No',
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
