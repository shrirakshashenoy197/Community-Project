import {
  BOOK_CATEGORIES,
  EXCHANGE_STATUSES,
  LibraryState,
} from '../types/library';

export interface PdfReportOptions {
  preparedBy?: string;
  hasDemoRecords: boolean;
  isTransactionOverdue: (tx: LibraryState['transactions'][number]) => boolean;
}

const A4_WIDTH_PX = 1240; // ~150 DPI
const A4_HEIGHT_PX = 1754;
const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const MARGIN_X = 76;
const MARGIN_TOP = 72;
const MARGIN_BOTTOM = 84;
const CONTENT_WIDTH = A4_WIDTH_PX - MARGIN_X * 2;

const NAVY = '#0F2342';
const TEAL = '#0D7377';
const SLATE_TEXT = '#334155';
const MUTED_TEXT = '#64748B';
const BORDER = '#D6D0C4';
const CREAM_BG = '#FAF8F4';
const CRIMSON = '#B91C1C';
const AMBER = '#B45309';

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildPdfFromJpegs(
  pages: { bytes: Uint8Array; width: number; height: number }[]
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushBytes = (arr: Uint8Array) => {
    chunks.push(arr);
    offset += arr.length;
  };

  const pushStr = (str: string) => {
    pushBytes(encoder.encode(str));
  };

  // PDF Header with binary marker
  pushStr('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // For page i (0..N-1):
  //   pageObj = 3 + i * 3
  //   contentObj = 4 + i * 3
  //   imageObj = 5 + i * 3
  const totalObjects = 2 + pages.length * 3;
  const offsets: number[] = new Array(totalObjects + 1).fill(0);

  const pageRefs = pages
    .map((_, i) => `${3 + i * 3} 0 R`)
    .join(' ');

  // 1: Catalog
  offsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets[2] = offset;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [ ${pageRefs} ] /Count ${pages.length} >>\nendobj\n`
  );

  pages.forEach((page, i) => {
    const pageObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const imageObj = 5 + i * 3;

    const contentStream = `q\n${A4_WIDTH_PT.toFixed(2)} 0 0 ${A4_HEIGHT_PT.toFixed(
      2
    )} 0 0 cm\n/Im${i} Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);

    // Page object
    offsets[pageObj] = offset;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT.toFixed(
        2
      )} ${A4_HEIGHT_PT.toFixed(
        2
      )}] /Resources << /XObject << /Im${i} ${imageObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    // Content stream object
    offsets[contentObj] = offset;
    pushStr(
      `${contentObj} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`
    );
    pushBytes(contentBytes);
    pushStr('\nendstream\nendobj\n');

    // Image XObject
    offsets[imageObj] = offset;
    pushStr(
      `${imageObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`
    );
    pushBytes(page.bytes);
    pushStr('\nendstream\nendobj\n');
  });

  // Cross-reference table
  const xrefStart = offset;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let objNum = 1; objNum <= totalObjects; objNum++) {
    const padded = String(offsets[objNum]).padStart(10, '0');
    pushStr(`${padded} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );

  // Combine into single ArrayBuffer-backed Uint8Array for strict TS Blob compatibility
  const combined = new Uint8Array(offset);
  let cursor = 0;
  for (const chunk of chunks) {
    combined.set(chunk, cursor);
    cursor += chunk.length;
  }

  return new Blob([combined], { type: 'application/pdf' });
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}...`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}...`;
}

export async function exportLibraryReportPdf(
  state: LibraryState,
  options: PdfReportOptions
): Promise<string> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const canvases: HTMLCanvasElement[] = [];
  let canvas = document.createElement('canvas');
  canvas.width = A4_WIDTH_PX;
  canvas.height = A4_HEIGHT_PX;
  let ctx = canvas.getContext('2d')!;
  canvases.push(canvas);

  const initPageBackground = (c: CanvasRenderingContext2D, pageIndex: number) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, A4_WIDTH_PX, A4_HEIGHT_PX);

    // Top thin institutional accent strip
    c.fillStyle = NAVY;
    c.fillRect(0, 0, A4_WIDTH_PX, 12);
    c.fillStyle = TEAL;
    c.fillRect(0, 12, A4_WIDTH_PX, 4);

    if (pageIndex > 0) {
      c.fillStyle = MUTED_TEXT;
      c.font = '500 18px "Plus Jakarta Sans", sans-serif';
      c.fillText(
        "St. Dominic's Digital Library · Reports & Analytics (Continued)",
        MARGIN_X,
        48
      );
      c.strokeStyle = BORDER;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(MARGIN_X, 60);
      c.lineTo(A4_WIDTH_PX - MARGIN_X, 60);
      c.stroke();
    }
  };

  initPageBackground(ctx, 0);
  let y = MARGIN_TOP;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > A4_HEIGHT_PX - MARGIN_BOTTOM) {
      canvas = document.createElement('canvas');
      canvas.width = A4_WIDTH_PX;
      canvas.height = A4_HEIGHT_PX;
      ctx = canvas.getContext('2d')!;
      canvases.push(canvas);
      initPageBackground(ctx, canvases.length - 1);
      y = 84;
    }
  };

  const drawSectionHeading = (title: string, subtitle?: string) => {
    ensureSpace(subtitle ? 72 : 48);
    ctx.fillStyle = NAVY;
    ctx.font = '700 26px "Playfair Display", Georgia, serif';
    ctx.fillText(title, MARGIN_X, y);
    y += 28;
    if (subtitle) {
      ctx.fillStyle = MUTED_TEXT;
      ctx.font = '400 17px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(subtitle, MARGIN_X, y);
      y += 22;
    }
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, y);
    ctx.lineTo(A4_WIDTH_PX - MARGIN_X, y);
    ctx.stroke();
    y += 22;
  };

  // --- PAGE 1 INSTITUTIONAL LETTERHEAD ---
  ctx.fillStyle = TEAL;
  ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    "ST. DOMINIC'S SCHOOL · BANTWAL, KARNATAKA · DISCOVER. READ. SHARE.",
    MARGIN_X,
    y
  );
  y += 38;

  ctx.fillStyle = NAVY;
  ctx.font = '700 40px "Playfair Display", Georgia, serif';
  ctx.fillText('Library Analytics & Inventory Report', MARGIN_X, y);
  y += 32;

  const nowStr = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx.fillStyle = SLATE_TEXT;
  ctx.font = '400 18px "Plus Jakarta Sans", sans-serif';
  const preparedLabel = options.preparedBy?.trim()
    ? `Prepared by: ${options.preparedBy.trim()}   ·   `
    : '';
  ctx.fillText(`${preparedLabel}Generated: ${nowStr}`, MARGIN_X, y);
  y += 28;

  // Digitization & Demo Notice Box
  ctx.fillStyle = CREAM_BG;
  ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, options.hasDemoRecords ? 68 : 48);
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 1;
  ctx.strokeRect(MARGIN_X, y, CONTENT_WIDTH, options.hasDemoRecords ? 68 : 48);

  ctx.fillStyle = NAVY;
  ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'Library digitization is in progress. Counts below reflect verified records currently in the digital catalogue.',
    MARGIN_X + 16,
    y + 28
  );
  if (options.hasDemoRecords) {
    ctx.fillStyle = AMBER;
    ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      'Note: Demonstration sample records are currently included in this browser catalogue.',
      MARGIN_X + 16,
      y + 52
    );
  }
  y += (options.hasDemoRecords ? 68 : 48) + 32;

  // --- COMPUTE METRICS ---
  const totalTitles = state.books.length;
  const totalSuppliedRows = state.books.reduce(
    (sum, b) => sum + (b.sourceEntriesCount || 1),
    0
  );
  const totalVolumeRecords = state.books.filter((b) =>
    Boolean(b.setName || b.volumeNumber)
  ).length;
  const totalDuplicateEntries = state.books.reduce(
    (sum, b) => sum + Math.max(0, (b.sourceEntriesCount || 1) - 1),
    0
  );
  const verifiedAuthorsCount = state.books.filter(
    (b) => b.authorVerificationStatus === 'Verified'
  ).length;
  const probableAuthorsCount = state.books.filter(
    (b) => b.authorVerificationStatus === 'Probable'
  ).length;
  const unidentifiedAuthorsCount =
    totalTitles - verifiedAuthorsCount - probableAuthorsCount;
  const verifiedDdcCount = state.books.filter(
    (b) =>
      (b.ddcVerificationStatus === 'Verified' ||
        (!b.ddcVerificationStatus && b.ddc.trim() !== '')) &&
      b.ddc.trim() !== ''
  ).length;
  const incompleteTitlesCount = state.books.filter(
    (b) =>
      Boolean(b.hasIncompleteTitle) ||
      b.title.includes('...') ||
      /unreadable title/i.test(b.title)
  ).length;
  const fullyVerifiedCount = state.books.filter(
    (b) =>
      b.verificationStatus === 'Verified' &&
      b.authorVerificationStatus === 'Verified' &&
      b.ddcVerificationStatus === 'Verified' &&
      !b.hasIncompleteTitle &&
      !b.requiresPhysicalInspection
  ).length;
  const awaitingPhysicalCheckCount = state.books.filter(
    (b) =>
      Boolean(b.requiresPhysicalInspection) ||
      b.verificationStatus === 'Needs physical book check' ||
      Boolean(b.hasIncompleteTitle)
  ).length;

  const verifiedBooks = state.books.filter((b) => b.copyCountVerified);
  const verifiedIds = new Set(verifiedBooks.map((b) => b.id));
  const verifiedCopies = state.copies.filter((c) => verifiedIds.has(c.bookId));
  const availableCopies = verifiedCopies.filter((c) => c.status === 'Available').length;
  const issuedCopies = verifiedCopies.filter((c) => c.status === 'Issued').length;
  const repairCopies = verifiedCopies.filter((c) => c.status === 'Missing / Repair').length;
  const activeBorrowings = state.transactions.filter((t) => t.status === 'Issued');
  const overdueBorrowings = activeBorrowings.filter((t) =>
    options.isTransactionOverdue(t)
  );

  // --- 1. EXECUTIVE SUMMARY & VERIFICATION AUDIT GRID ---
  drawSectionHeading('1. Executive Library & Verification Summary');
  const kpis = [
    { label: 'Total Catalogue Entries', value: String(totalTitles), color: NAVY },
    { label: 'Supplied Source Rows', value: String(totalSuppliedRows), color: NAVY },
    { label: 'Set Vol. / Repeat Entries', value: `${totalVolumeRecords} / ${totalDuplicateEntries}`, color: NAVY },
    { label: 'Verified Authors', value: String(verifiedAuthorsCount), color: TEAL },
    { label: 'Probable / Unidentified Authors', value: `${probableAuthorsCount} / ${unidentifiedAuthorsCount}`, color: AMBER },
    { label: 'Verified DDC Numbers', value: `${verifiedDdcCount} / ${totalTitles}`, color: TEAL },
    { label: 'Fully Verified Records', value: String(fullyVerifiedCount), color: TEAL },
    { label: 'Incomplete Titles Flagged', value: String(incompleteTitlesCount), color: CRIMSON },
    { label: 'Awaiting Physical Inspection', value: String(awaitingPhysicalCheckCount), color: AMBER },
    { label: 'Confirmed Physical Copies', value: String(verifiedCopies.length), color: TEAL },
    { label: 'Available / Issued Copies', value: `${availableCopies} / ${issuedCopies}`, color: NAVY },
    {
      label: 'Members / Pending Returns',
      value: `${state.students.length} / ${activeBorrowings.length}`,
      color: overdueBorrowings.length > 0 ? CRIMSON : NAVY,
    },
  ];

  const cardW = (CONTENT_WIDTH - 32) / 3;
  const cardH = 82;
  ensureSpace(cardH * 4 + 54);

  kpis.forEach((kpi, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const cx = MARGIN_X + col * (cardW + 16);
    const cy = y + row * (cardH + 14);

    ctx.fillStyle = CREAM_BG;
    ctx.fillRect(cx, cy, cardW, cardH);
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, cy, cardW, cardH);

    ctx.fillStyle = MUTED_TEXT;
    ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(kpi.label, cx + 14, cy + 26);

    ctx.fillStyle = kpi.color;
    ctx.font = '600 25px "JetBrains Mono", monospace';
    ctx.fillText(kpi.value, cx + 14, cy + 62);
  });
  y += cardH * 4 + 62;

  // --- 2. UNIQUE TITLES BY CATEGORY ---
  drawSectionHeading(
    '2. Unique Titles by Category',
    `Distribution across 8 categories (${totalTitles} total unique titles)`
  );

  const catCounts = BOOK_CATEGORIES.map((category) => ({
    category,
    count: state.books.filter((b) => b.category === category).length,
  }));
  const maxCat = Math.max(1, ...catCounts.map((c) => c.count));

  ensureSpace(catCounts.length * 36 + 16);
  catCounts.forEach((row) => {
    const labelW = 290;
    const barMaxW = CONTENT_WIDTH - labelW - 80;
    const barW = row.count === 0 ? 0 : Math.max(10, (row.count / maxCat) * barMaxW);

    ctx.fillStyle = SLATE_TEXT;
    ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(row.category, MARGIN_X, y + 18);

    ctx.fillStyle = '#EFECE4';
    ctx.fillRect(MARGIN_X + labelW, y + 5, barMaxW, 16);

    if (barW > 0) {
      ctx.fillStyle = TEAL;
      ctx.fillRect(MARGIN_X + labelW, y + 5, barW, 16);
    }

    ctx.fillStyle = NAVY;
    ctx.font = '600 17px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(String(row.count), A4_WIDTH_PX - MARGIN_X, y + 18);
    ctx.textAlign = 'left';

    y += 34;
  });
  y += 20;

  // --- 3. INVENTORY & EXCHANGE BREAKDOWN ---
  drawSectionHeading(
    '3. Verified Inventory & Exchange Summary',
    `${verifiedBooks.length} titles with verified copy counts · ${
      totalTitles - verifiedBooks.length
    } titles awaiting copy verification`
  );

  ensureSpace(130);
  if (verifiedCopies.length > 0) {
    const totalV = verifiedCopies.length;
    const availW = (availableCopies / totalV) * CONTENT_WIDTH;
    const issuedW = (issuedCopies / totalV) * CONTENT_WIDTH;
    const repairW = (repairCopies / totalV) * CONTENT_WIDTH;

    ctx.fillStyle = '#EFECE4';
    ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, 24);
    if (availW > 0) {
      ctx.fillStyle = TEAL;
      ctx.fillRect(MARGIN_X, y, availW, 24);
    }
    if (issuedW > 0) {
      ctx.fillStyle = NAVY;
      ctx.fillRect(MARGIN_X + availW, y, issuedW, 24);
    }
    if (repairW > 0) {
      ctx.fillStyle = AMBER;
      ctx.fillRect(MARGIN_X + availW + issuedW, y, repairW, 24);
    }
    y += 46;

    ctx.fillStyle = SLATE_TEXT;
    ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      `Available: ${availableCopies}   ·   Currently Issued: ${issuedCopies}   ·   Missing / Repair: ${repairCopies}   ·   Total Verified: ${totalV}`,
      MARGIN_X,
      y
    );
    y += 34;
  } else {
    ctx.fillStyle = MUTED_TEXT;
    ctx.font = '400 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('No verified physical copies recorded yet.', MARGIN_X, y + 10);
    y += 36;
  }

  const exchCounts = EXCHANGE_STATUSES.map(
    (st) => `${st}: ${state.exchanges.filter((e) => e.status === st).length}`
  ).join('   ·   ');
  ctx.fillStyle = NAVY;
  ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Book Exchange & Donation Requests — ${exchCounts}`, MARGIN_X, y + 6);
  y += 40;

  // --- HELPER FOR CLEAN PRINT TABLES ---
  const drawTable = (
    headers: { label: string; width: number; align?: 'left' | 'right' }[],
    rows: { cells: string[]; highlightColor?: string }[],
    emptyText: string
  ) => {
    if (rows.length === 0) {
      ensureSpace(44);
      ctx.fillStyle = MUTED_TEXT;
      ctx.font = '400 17px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(emptyText, MARGIN_X, y + 12);
      y += 40;
      return;
    }

    const drawHeaderRow = () => {
      ensureSpace(44);
      ctx.fillStyle = CREAM_BG;
      ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, 34);
      ctx.strokeStyle = BORDER;
      ctx.lineWidth = 1;
      ctx.strokeRect(MARGIN_X, y, CONTENT_WIDTH, 34);

      let x = MARGIN_X + 12;
      ctx.fillStyle = NAVY;
      ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
      headers.forEach((h) => {
        if (h.align === 'right') {
          ctx.textAlign = 'right';
          ctx.fillText(h.label, x + h.width - 20, y + 22);
          ctx.textAlign = 'left';
        } else {
          ctx.fillText(h.label, x, y + 22);
        }
        x += h.width;
      });
      y += 34;
    };

    drawHeaderRow();

    rows.forEach((row) => {
      if (y + 34 > A4_HEIGHT_PX - MARGIN_BOTTOM) {
        ensureSpace(70);
        drawHeaderRow();
      }
      ctx.strokeStyle = '#ECE8DF';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, y + 34);
      ctx.lineTo(A4_WIDTH_PX - MARGIN_X, y + 34);
      ctx.stroke();

      let x = MARGIN_X + 12;
      row.cells.forEach((cell, idx) => {
        const h = headers[idx];
        const isLast = idx === row.cells.length - 1;
        ctx.fillStyle = isLast && row.highlightColor ? row.highlightColor : SLATE_TEXT;
        ctx.font =
          idx === 0 && cell.startsWith('#')
            ? '600 15px "JetBrains Mono", monospace'
            : '400 15px "Plus Jakarta Sans", sans-serif';

        const clipped = truncateText(ctx, cell, h.width - 24);
        if (h.align === 'right') {
          ctx.textAlign = 'right';
          ctx.fillText(clipped, x + h.width - 20, y + 22);
          ctx.textAlign = 'left';
        } else {
          ctx.fillText(clipped, x, y + 22);
        }
        x += h.width;
      });
      y += 34;
    });
    y += 26;
  };

  // --- 4. MOST FREQUENTLY BORROWED BOOKS ---
  drawSectionHeading('4. Most Frequently Borrowed Books');
  const borrowMap = new Map<number, number>();
  state.transactions.forEach((tx) => {
    borrowMap.set(tx.bookId, (borrowMap.get(tx.bookId) || 0) + 1);
  });
  const mostBorrowed = Array.from(borrowMap.entries())
    .map(([bookId, count]) => ({
      book: state.books.find((b) => b.id === bookId),
      bookId,
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  drawTable(
    [
      { label: 'Rank', width: 80 },
      { label: 'Book Title', width: 580 },
      { label: 'Category', width: 280 },
      { label: 'Loans', width: CONTENT_WIDTH - 940, align: 'right' },
    ],
    mostBorrowed.map((item, idx) => ({
      cells: [
        String(idx + 1),
        item.book?.title || `Book #${item.bookId}`,
        item.book?.category || 'Others',
        String(item.count),
      ],
    })),
    'No circulation transactions recorded yet.'
  );

  // --- 5. CURRENT BORROWINGS & OVERDUE BOOKS ---
  drawSectionHeading(
    '5. Current Borrowings & Overdue Books',
    `${activeBorrowings.length} active loans · ${overdueBorrowings.length} overdue`
  );

  drawTable(
    [
      { label: 'Book Title', width: 380 },
      { label: 'Student Member', width: 290 },
      { label: 'Issue Date', width: 145 },
      { label: 'Due Date', width: 145 },
      { label: 'Status', width: CONTENT_WIDTH - 960, align: 'right' },
    ],
    activeBorrowings.map((tx) => {
      const book = state.books.find((b) => b.id === tx.bookId);
      const student = state.students.find((s) => s.id === tx.studentId);
      const overdue = options.isTransactionOverdue(tx);
      return {
        cells: [
          book?.title || `Book #${tx.bookId}`,
          `${student?.name || tx.studentId}${student?.grade ? ` (${student.grade})` : ''}`,
          tx.issueDate,
          tx.dueDate,
          overdue ? 'OVERDUE' : 'Issued',
        ],
        highlightColor: overdue ? CRIMSON : AMBER,
      };
    }),
    'No books are currently checked out.'
  );

  // --- 6. NEWLY ADDED TITLES ---
  drawSectionHeading('6. Recently Added Catalogue Titles');
  const recentBooks = [...state.books]
    .sort((a, b) => (a.addedAt < b.addedAt ? 1 : a.addedAt > b.addedAt ? -1 : b.id - a.id))
    .slice(0, 10);

  drawTable(
    [
      { label: 'ID', width: 85 },
      { label: 'Book Title', width: 470 },
      { label: 'Category', width: 240 },
      { label: 'Verification', width: 170 },
      { label: 'Added Date', width: CONTENT_WIDTH - 965, align: 'right' },
    ],
    recentBooks.map((b) => ({
      cells: [
        `#${b.id}`,
        b.title,
        b.category,
        b.verificationStatus,
        b.addedAt,
      ],
    })),
    'No titles added to the catalogue yet.'
  );

  // --- LIBRARIAN SIGN-OFF BLOCK ---
  ensureSpace(120);
  y += 24;
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, y + 48);
  ctx.lineTo(MARGIN_X + 320, y + 48);
  ctx.moveTo(A4_WIDTH_PX - MARGIN_X - 320, y + 48);
  ctx.lineTo(A4_WIDTH_PX - MARGIN_X, y + 48);
  ctx.stroke();

  ctx.fillStyle = MUTED_TEXT;
  ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Librarian Signature & Date', MARGIN_X, y + 72);
  ctx.fillText('Principal / School Seal', A4_WIDTH_PX - MARGIN_X - 320, y + 72);

  // --- STAMP PAGE FOOTERS ON ALL PAGES ---
  const totalPages = canvases.length;
  canvases.forEach((c, idx) => {
    const pageCtx = c.getContext('2d')!;
    const footerY = A4_HEIGHT_PX - 36;
    pageCtx.strokeStyle = BORDER;
    pageCtx.lineWidth = 1;
    pageCtx.beginPath();
    pageCtx.moveTo(MARGIN_X, footerY - 20);
    pageCtx.lineTo(A4_WIDTH_PX - MARGIN_X, footerY - 20);
    pageCtx.stroke();

    pageCtx.fillStyle = MUTED_TEXT;
    pageCtx.font = '400 15px "Plus Jakarta Sans", sans-serif';
    pageCtx.fillText(
      "St. Dominic's Digital Library · St. Dominic's School, Bantwal, Karnataka",
      MARGIN_X,
      footerY
    );

    pageCtx.textAlign = 'right';
    pageCtx.fillText(
      `Page ${idx + 1} of ${totalPages}`,
      A4_WIDTH_PX - MARGIN_X,
      footerY
    );
    pageCtx.textAlign = 'left';
  });

  // Encode pages to JPEG and build PDF
  const jpegPages = canvases.map((c) => {
    const dataUrl = c.toDataURL('image/jpeg', 0.92);
    const base64 = dataUrl.split(',')[1];
    return {
      bytes: base64ToUint8Array(base64),
      width: c.width,
      height: c.height,
    };
  });

  const pdfBlob = buildPdfFromJpegs(jpegPages);
  const dateStamp = new Date().toISOString().split('T')[0];
  const fileName = `st_dominics_library_report_${dateStamp}.pdf`;

  const url = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return fileName;
}
