/**
 * Unicode-safe search tokenization for English + Kannada (U+0C80–U+0CFF) school library records.
 * Generates bounded <= 40 tokens compatible with Firestore array-contains queries & security rules.
 */

export const MAX_SEARCH_TOKENS = 40;

export function normalizeUnicodeText(input: string | undefined | null): string {
  if (!input) return '';
  return input.normalize('NFC').toLowerCase().trim();
}

/**
 * Splits a string into meaningful words while keeping Kannada combining marks (vowel signs,
 * halant/virama, anusvara, visarga) attached to their base syllables.
 */
export function extractUnicodeWords(input: string | undefined | null): string[] {
  const normalized = normalizeUnicodeText(input);
  if (!normalized) return [];
  // Keep Latin letters/digits, Kannada block (\u0C80-\u0CFF), and decimals/dots inside DDC codes
  const cleaned = normalized.replace(/[^a-z0-9\u0C80-\u0CFF.\s]+/g, ' ');
  return cleaned
    .split(/\s+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .filter((w) => w.length >= 1);
}

export function buildSearchTokens(fields: {
  accessionNumber?: number | string;
  bookId?: number;
  bookNumber?: number;
  title?: string;
  titleKannada?: string;
  author?: string;
  authorKannada?: string;
  ddc?: string;
  publisher?: string;
  isbn?: string;
  shelfLocation?: string;
}): string[] {
  const tokens = new Set<string>();

  const add = (tok: string) => {
    const clean = tok.trim();
    if (!clean || clean.length > 120) return;
    if (tokens.size < MAX_SEARCH_TOKENS) {
      tokens.add(clean);
    }
  };

  // High-priority exact identifiers first so they are never truncated
  if (fields.accessionNumber !== undefined && fields.accessionNumber !== null) {
    const accStr = String(fields.accessionNumber).trim();
    if (accStr) {
      add(accStr);
      add(`acc:${accStr}`);
    }
  }
  if (fields.bookId !== undefined) {
    add(String(fields.bookId));
  }
  if (fields.bookNumber !== undefined) {
    add(String(fields.bookNumber));
  }

  const ddcClean = normalizeUnicodeText(fields.ddc);
  if (ddcClean) {
    add(ddcClean);
    const ddcMain = ddcClean.split('.')[0];
    if (ddcMain) add(ddcMain);
  }

  const isbnClean = normalizeUnicodeText(fields.isbn).replace(/[-\s]+/g, '');
  if (isbnClean) add(isbnClean);

  const primarySources = [
    fields.title,
    fields.titleKannada,
    fields.author,
    fields.authorKannada,
    fields.publisher,
    fields.shelfLocation,
  ];

  const allWords: string[] = [];
  for (const src of primarySources) {
    for (const w of extractUnicodeWords(src)) {
      allWords.push(w);
      add(w);
    }
  }

  // Add useful prefixes (2..6 code points) for fast debounced prefix typing in English & Kannada
  for (const word of allWords) {
    if (tokens.size >= MAX_SEARCH_TOKENS) break;
    const chars = Array.from(word);
    if (chars.length >= 2) {
      for (let len = 2; len <= Math.min(6, chars.length - 1); len++) {
        if (tokens.size >= MAX_SEARCH_TOKENS) break;
        add(chars.slice(0, len).join(''));
      }
    }
  }

  return Array.from(tokens).slice(0, MAX_SEARCH_TOKENS);
}

/**
 * Picks the strongest single token from a user's search query for Firestore's array-contains
 * index lookup, while the remaining words refine the returned page cleanly.
 */
export function extractPrimaryQueryToken(rawQuery: string): string {
  const words = extractUnicodeWords(rawQuery);
  if (words.length === 0) return '';
  // Prefer numeric token (accession number or DDC) if entered, otherwise longest word
  const numeric = words.find((w) => /^\d+(\.\d+)?$/.test(w));
  if (numeric) return numeric;
  return [...words].sort((a, b) => b.length - a.length)[0];
}

export function matchesSearchTerms(
  haystackParts: Array<string | number | undefined | null>,
  rawQuery: string
): boolean {
  const terms = extractUnicodeWords(rawQuery);
  if (terms.length === 0) return true;
  const combined = haystackParts
    .map((p) => (p === undefined || p === null ? '' : normalizeUnicodeText(String(p))))
    .join(' ');
  return terms.every((term) => combined.includes(term));
}
