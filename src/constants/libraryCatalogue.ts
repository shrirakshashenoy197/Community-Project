import { BookCategory, BookLanguage } from '../types/library';

export interface SuppliedBookRow {
  sourceSection: string;
  title: string;
  author: string;
  ddc: string;
  category: BookCategory;
  language: BookLanguage;
  setName?: string;
  volumeNumber?: string;
  volumeSubtitle?: string;
  localShelfLabel?: string;
  knownOtherVolumes?: string;
  partialTitle?: boolean;
  notes?: string;
}

export const CATALOGUE_MIGRATION_FLAG_KEY = 'st_dominics_catalogue_migration_v1_done';
export const CATALOGUE_MIGRATION_VERSION = '2026-11-30-verified-shelf-v1';
export const VERIFIED_IMPORT_DATE = '2026-11-30';

/**
 * Complete hardcoded verified shelf records for St. Dominic's School Digital Library, Bantwal.
 * Placeholder/blank rows from the working list (381-row register) are intentionally excluded;
 * all 230 verified shelf entries across encyclopedia sets, science, dictionaries, music/culture,
 * Kannada books, Bible stories, modern novels, and classic literature are preserved verbatim.
 */
export const VERIFIED_SHELF_BOOK_RECORDS: SuppliedBookRow[] = [
  // =========================================================================
  // 2. ENCYCLOPEDIA SETS & OTHER ENCYCLOPEDIAS (35 rows)
  // =========================================================================
  {
    sourceSection: 'Encyclopedia Sets — Merit Students Encyclopedia',
    title: 'Merit Students Encyclopedia - Vol 4 – CAISSON to CLOISONNE',
    author: '',
    ddc: '030',
    category: 'Reference Books',
    language: 'English',
    setName: 'Merit Students Encyclopedia',
    volumeNumber: 'Vol 4',
    volumeSubtitle: 'CAISSON to CLOISONNE',
    knownOtherVolumes: '1, 2, 3, 6, 8, 13 (and others where present)',
  },
  {
    sourceSection: 'Encyclopedia Sets — Merit Students Encyclopedia',
    title: 'Merit Students Encyclopedia - Vol 5 – CLOISTER to DIGITALIS',
    author: '',
    ddc: '030',
    category: 'Reference Books',
    language: 'English',
    setName: 'Merit Students Encyclopedia',
    volumeNumber: 'Vol 5',
    volumeSubtitle: 'CLOISTER to DIGITALIS',
    knownOtherVolumes: '1, 2, 3, 6, 8, 13 (and others where present)',
  },
  {
    sourceSection: 'Encyclopedia Sets — Merit Students Encyclopedia',
    title: 'Merit Students Encyclopedia - Vol 7',
    author: '',
    ddc: '030',
    category: 'Reference Books',
    language: 'English',
    setName: 'Merit Students Encyclopedia',
    volumeNumber: 'Vol 7',
    knownOtherVolumes: '1, 2, 3, 6, 8, 13 (and others where present)',
  },
  {
    sourceSection: 'Encyclopedia Sets — Merit Students Encyclopedia',
    title: 'Merit Students Encyclopedia - Vol 9 – HOLBEIN to IRONWOOD',
    author: '',
    ddc: '030',
    category: 'Reference Books',
    language: 'English',
    setName: 'Merit Students Encyclopedia',
    volumeNumber: 'Vol 9',
    volumeSubtitle: 'HOLBEIN to IRONWOOD',
    knownOtherVolumes: '1, 2, 3, 6, 8, 13 (and others where present)',
  },
  {
    sourceSection: 'Encyclopedia Sets — Merit Students Encyclopedia',
    title: 'Merit Students Encyclopedia - Vol 10 – LATOUR',
    author: '',
    ddc: '030',
    category: 'Reference Books',
    language: 'English',
    setName: 'Merit Students Encyclopedia',
    volumeNumber: 'Vol 10',
    volumeSubtitle: 'LATOUR',
    knownOtherVolumes: '1, 2, 3, 6, 8, 13 (and others where present)',
  },
  {
    sourceSection: 'Encyclopedia Sets — Merit Students Encyclopedia',
    title: 'Merit Students Encyclopedia - Vol 11 – MASQUE',
    author: '',
    ddc: '030',
    category: 'Reference Books',
    language: 'English',
    setName: 'Merit Students Encyclopedia',
    volumeNumber: 'Vol 11',
    volumeSubtitle: 'MASQUE',
    knownOtherVolumes: '1, 2, 3, 6, 8, 13 (and others where present)',
  },
  {
    sourceSection: 'Encyclopedia Sets — Merit Students Encyclopedia',
    title: 'Merit Students Encyclopedia - Vol 12 – MASS to MUSES',
    author: '',
    ddc: '030',
    category: 'Reference Books',
    language: 'English',
    setName: 'Merit Students Encyclopedia',
    volumeNumber: 'Vol 12',
    volumeSubtitle: 'MASS to MUSES',
    knownOtherVolumes: '1, 2, 3, 6, 8, 13 (and others where present)',
  },

  // The New Complete Medical and Health Encyclopedia (DDC 610.3, Local Shelf 030 RIC)
  {
    sourceSection: 'Encyclopedia Sets — Medical & Health',
    title: 'The New Complete Medical and Health Encyclopedia - Volume 1',
    author: 'Richard J. Wagman, M.D.',
    ddc: '610.3',
    localShelfLabel: '030 RIC',
    category: 'Reference Books',
    language: 'English',
    setName: 'The New Complete Medical and Health Encyclopedia',
    volumeNumber: 'Volume 1',
    notes: 'Local library sticker: 030 RIC; subject DDC preserved as 610.3',
  },
  {
    sourceSection: 'Encyclopedia Sets — Medical & Health',
    title: 'The New Complete Medical and Health Encyclopedia - Volume 2',
    author: 'Richard J. Wagman, M.D.',
    ddc: '610.3',
    localShelfLabel: '030 RIC',
    category: 'Reference Books',
    language: 'English',
    setName: 'The New Complete Medical and Health Encyclopedia',
    volumeNumber: 'Volume 2',
    notes: 'Local library sticker: 030 RIC; subject DDC preserved as 610.3',
  },
  {
    sourceSection: 'Encyclopedia Sets — Medical & Health',
    title: 'The New Complete Medical and Health Encyclopedia - Volume 3',
    author: 'Richard J. Wagman, M.D.',
    ddc: '610.3',
    localShelfLabel: '030 RIC',
    category: 'Reference Books',
    language: 'English',
    setName: 'The New Complete Medical and Health Encyclopedia',
    volumeNumber: 'Volume 3',
    notes: 'Local library sticker: 030 RIC; subject DDC preserved as 610.3',
  },

  // Scholastic Encyclopedia (22 volumes + 1 duplicate Vol 18 entry = 23 rows)
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 1 – A', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 1', volumeSubtitle: 'A' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 2 – B', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 2', volumeSubtitle: 'B' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 3 – C-Ch', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 3', volumeSubtitle: 'C-Ch' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 4 – Ci-Cz', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 4', volumeSubtitle: 'Ci-Cz' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 5 – D', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 5', volumeSubtitle: 'D' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 6 – E', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 6', volumeSubtitle: 'E' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 7 – F', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 7', volumeSubtitle: 'F' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 8 – G', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 8', volumeSubtitle: 'G' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 9 – H', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 9', volumeSubtitle: 'H' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 10 – I', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 10', volumeSubtitle: 'I' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 11 – J-K', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 11', volumeSubtitle: 'J-K' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 12 – L', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 12', volumeSubtitle: 'L' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 13 – M', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 13', volumeSubtitle: 'M' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 14 – N-O', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 14', volumeSubtitle: 'N-O' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 15 – P', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 15', volumeSubtitle: 'P' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 16 – Q-R', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 16', volumeSubtitle: 'Q-R' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 17 – S-Sn', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 17', volumeSubtitle: 'S-Sn' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 18 – So-Sz', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 18', volumeSubtitle: 'So-Sz' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 18 – So-Sz', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 18', volumeSubtitle: 'So-Sz', notes: 'Additional Vol 18 – So-Sz entry preserved as separate physical copy candidate' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 19 – T', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 19', volumeSubtitle: 'T' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 20 – U-V', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 20', volumeSubtitle: 'U-V' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 21 – W-X-Y-Z', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 21', volumeSubtitle: 'W-X-Y-Z' },
  { sourceSection: 'Encyclopedia Sets — Scholastic Encyclopedia', title: 'Scholastic Encyclopedia - Vol 22 – Research Guide Index', author: '', ddc: '030', category: 'Reference Books', language: 'English', setName: 'Scholastic Encyclopedia', volumeNumber: 'Vol 22', volumeSubtitle: 'Research Guide Index' },

  // Other encyclopedia and reference titles
  { sourceSection: 'Other Encyclopedia & Reference Titles', title: 'Golden Minds Encyclopedia of Questions & Answers', author: '', ddc: '030', category: 'Reference Books', language: 'English' },
  { sourceSection: 'Other Encyclopedia & Reference Titles', title: 'Tell Me Why', author: '', ddc: '030', category: 'Reference Books', language: 'English' },

  // =========================================================================
  // 3. SCIENCE BOOKS (53 rows)
  // =========================================================================
  { sourceSection: 'Science Books', title: 'Science Across Cultures', author: '', ddc: '509', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Life in the Reptilian Realm', author: '', ddc: '597.9', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Global Warming', author: '', ddc: '363.738', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Know About Science - Light and Colour', author: '', ddc: '535', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Know About Science - Industry', author: '', ddc: '600', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Know About Science - Sound', author: '', ddc: '534', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Know About Science - How Does It Work', author: '', ddc: '600', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Know About Science - Discoveries', author: '', ddc: '500', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Know About Science - Plant Kingdom', author: '', ddc: '580', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Know About Science - Magnetism', author: '', ddc: '538', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Know About Science - Inventions', author: '', ddc: '600', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Foundation Science Physics for Class 9', author: '', ddc: '530', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Foundation Science Chemistry for Class 10', author: '', ddc: '540', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Foundation Science Biology for Class 10', author: '', ddc: '570', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Science Experiments - Everyday Chemistry', author: '', ddc: '540.7', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Science Experiments - Sound and Hearing', author: '', ddc: '534', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Science Experiments - Heat and Energy', author: '', ddc: '536', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Science Experiments - Our Environment', author: '', ddc: '577', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Science Experiments - Force and Motion', author: '', ddc: '531', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Science Experiments - Light and Colour', author: '', ddc: '535', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Science Experiments - Inside Matter', author: '', ddc: '530', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Science Experiments - Weather and Climate', author: '', ddc: '551.6', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Science Experiments - Electricity and Magnetism', author: '', ddc: '537', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Science Experiments - Using Materials', author: '', ddc: '620', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Saving the Natural Earth', author: '', ddc: '333.72', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Natural Disasters', author: '', ddc: '551.2', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Amazing Creatures', author: '', ddc: '590', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Mission Conservation - Amphibian Power', author: '', ddc: '597.8', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Life in the Human World', author: '', ddc: '612', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Environment', author: '', ddc: '577', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Energy / Green Technology', author: '', ddc: '333.79', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Solar Power / Wind Power / Nuclear Energy', author: '', ddc: '621.47', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Life in the Plant Kingdom', author: '', ddc: '580', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Life in the Sky', author: '', ddc: '598', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Know Climate Change', author: '', ddc: '551.6', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Reduce Reuse Recycle', author: '', ddc: '363.7', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Future Power - Green Gadget Guide', author: '', ddc: '621.3', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Earthquakes and Volcanoes', author: '', ddc: '551.2', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Extreme Weather', author: '', ddc: '551.6', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Life in the Water', author: '', ddc: '591.7', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Natural Disasters', author: '', ddc: '551.2', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Extreme Weather', author: '', ddc: '551.6', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Natural Disasters That Shook the World', author: '', ddc: '551.2', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Exciting Environment', author: '', ddc: '577', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Life in the Water', author: '', ddc: '591.7', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Earthshaking Natural Disasters', author: '', ddc: '551.2', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Hurricanes, Typhoons and Tornadoes', author: '', ddc: '551.55', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: '101 Questions & Answers - Of Droughts and Floods', author: '', ddc: '551.2', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'Extreme Weather Woes', author: '', ddc: '551.6', category: 'Science', language: 'English' },
  { sourceSection: 'Science Books', title: 'The Science Library - Vol 1', author: '', ddc: '500', category: 'Science', language: 'English', setName: 'The Science Library', volumeNumber: 'Vol 1' },
  { sourceSection: 'Science Books', title: 'The Science Library - Vol 2', author: '', ddc: '500', category: 'Science', language: 'English', setName: 'The Science Library', volumeNumber: 'Vol 2' },
  { sourceSection: 'Science Books', title: 'The Science Library - Vol 3', author: '', ddc: '500', category: 'Science', language: 'English', setName: 'The Science Library', volumeNumber: 'Vol 3' },
  { sourceSection: 'Science Books', title: 'The Science Library - Vol 4', author: '', ddc: '500', category: 'Science', language: 'English', setName: 'The Science Library', volumeNumber: 'Vol 4' },

  // =========================================================================
  // 4. DICTIONARIES AND LANGUAGE REFERENCE BOOKS (15 rows)
  // =========================================================================
  { sourceSection: 'Dictionaries & Language Reference', title: 'English - Konkani Dictionary', author: '', ddc: '423.9', category: 'Reference Books', language: 'Multilingual' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'Students English - Hindi Dictionary', author: '', ddc: '423.9', category: 'Reference Books', language: 'Multilingual' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'D.K. B... Standard Dictionary', author: '', ddc: '423', category: 'Reference Books', language: 'English', partialTitle: true, notes: 'Partial title kept verbatim until full cover/spine title is verified' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'Dictionary', author: '', ddc: '423', category: 'Reference Books', language: 'English', partialTitle: true, notes: 'Generic title entry — publisher/edition needs verification' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'Oxford A-Z of Spelling', author: '', ddc: '423', category: 'Reference Books', language: 'English' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'Oxford A-Z of Grammar and Punctuation', author: '', ddc: '425', category: 'Reference Books', language: 'English' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'Pocket Oxford English Dictionary', author: '', ddc: '423', category: 'Reference Books', language: 'English' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'Oxford A-Z of English Usage', author: '', ddc: '425', category: 'Reference Books', language: 'English' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'Oxford Guide to Plain English', author: '', ddc: '425', category: 'Reference Books', language: 'English' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'Concise Dictionary', author: '', ddc: '423', category: 'Reference Books', language: 'English' },
  { sourceSection: 'Dictionaries & Language Reference', title: "Oxford Illustrated Children's Dictionary and Thesaurus", author: '', ddc: '423', category: 'Reference Books', language: 'English' },
  { sourceSection: 'Dictionaries & Language Reference', title: "Webster's Ninth New Collegiate Dictionary", author: '', ddc: '423', category: 'Reference Books', language: 'English' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'English - Kannada Dictionary', author: '', ddc: '423.9', category: 'Reference Books', language: 'Multilingual' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'English - Kannada - Konkani Dictionary', author: '', ddc: '423.9', category: 'Reference Books', language: 'Multilingual' },
  { sourceSection: 'Dictionaries & Language Reference', title: 'Illustrated Oxford Dictionary', author: '', ddc: '423', category: 'Reference Books', language: 'English' },

  // =========================================================================
  // 5. MUSIC, CULTURE AND GENERAL REFERENCE BOOKS (6 rows)
  // =========================================================================
  { sourceSection: 'Music, Culture & General Reference', title: 'The Ultimate SUFI Collection', author: '', ddc: '782.42', category: 'Others', language: 'English' },
  { sourceSection: 'Music, Culture & General Reference', title: 'Vaadya - A Timeless Celebration of Carnatic Classical Music', author: '', ddc: '780.95', category: 'Others', language: 'English' },
  { sourceSection: 'Music, Culture & General Reference', title: 'A Timeless Celebration of Indian Classical Music - 16 CD Pack', author: '', ddc: '780.95', category: 'Others', language: 'English' },
  { sourceSection: 'Music, Culture & General Reference', title: 'Ganam', author: '', ddc: '780.95', category: 'Others', language: 'English' },
  { sourceSection: 'Music, Culture & General Reference', title: 'Days That Shook The World', author: '', ddc: '909', category: 'History', language: 'English' },
  { sourceSection: 'Music, Culture & General Reference', title: 'Sur Saaz Aur Taal - 16 CD Pack', author: '', ddc: '780.95', category: 'Others', language: 'English' },

  // =========================================================================
  // 6. KANNADA BOOKS (24 rows)
  // =========================================================================
  { sourceSection: 'Kannada Books', title: 'ಕೋಟಿ ಚೆನ್ನಯ್ಯ', author: '', ddc: '894.814', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಕನ್ನಡ ಕಥೆಗಳು', author: '', ddc: '894.814', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಭಾರತದ ಮಹಾನ್ ವ್ಯಕ್ತಿಗಳು', author: '', ddc: '920.054', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಕುವೆಂಪು ಕವನಗಳು', author: '', ddc: '894.814', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಮಕ್ಕಳ ಕಥೆಗಳು', author: '', ddc: '894.8143', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಜೀವನ ಚರಿತ್ರೆ', author: '', ddc: '920', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಕನ್ನಡ ಸಾಹಿತ್ಯ', author: '', ddc: '894.814', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ದೇಶಭಕ್ತಿ ಗೀತೆಗಳು', author: '', ddc: '894.814', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಮಕ್ಕಳ ಪದ್ಯಗಳು', author: '', ddc: '894.814', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಶ್ರೀ ರಾಮಾಯಣ', author: '', ddc: '294.592', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಕನ್ನಡ ವ್ಯಾಕರಣ', author: '', ddc: '494.8145', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಭಗವದ್ಗೀತೆ', author: '', ddc: '294.592', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ವಿಜ್ಞಾನ ಕಥೆಗಳು', author: '', ddc: '500', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಕನ್ನಡ ನಿಘಂಟು', author: '', ddc: '494.8143', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಮಕ್ಕಳ ವಿಜ್ಞಾನ', author: '', ddc: '500', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಕರ್ನಾಟಕ ಇತಿಹಾಸ', author: '', ddc: '954.87', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಕನ್ನಡ ಕಾದಂಬರಿ', author: '', ddc: '894.8143', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಮಹಾಭಾರತ ಕಥೆಗಳು', author: '', ddc: '294.592', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: '150 ಕನ್ನಡ ಗಾದೆಗಳು', author: '', ddc: '398.9', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಕನ್ನಡ ಜಾನಪದ ಕಥೆಗಳು', author: '', ddc: '398.2', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಬಾಲ ಸಾಹಿತ್ಯ', author: '', ddc: '894.814', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಕನ್ನಡ ಕವನ ಸಂಕಲನ', author: '', ddc: '894.814', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಶ್ರೀ ಕೃಷ್ಣ ಕಥೆಗಳು', author: '', ddc: '294.592', category: 'Kannada Books', language: 'Kannada' },
  { sourceSection: 'Kannada Books', title: 'ಮಕ್ಕಳ ಚಿತ್ರ ಕಥೆಗಳು', author: '', ddc: '741.5', category: 'Kannada Books', language: 'Kannada' },

  // =========================================================================
  // 7. BIBLE STORY BOOKS (12 rows)
  // =========================================================================
  { sourceSection: 'Bible Story Books', title: 'Bible Stories - A Special Baby is Promised & Other Stories', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Bible Stories - A Special Baby is Promised & Other Stories', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Bible Stories - Four Men in the Furnace & Other Stories', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Bible Stories - Four Men in the Furnace & Other Stories', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Bible Stories - The Pearl of Great Price & Other Stories', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Bible Stories - Carrying the Cross & Other Stories', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Evergreen - More Bible Stories', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Bible Stories for Children', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Bible Stories for Children', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Bible Stories for Children', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Evergreen - Bible Stories', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },
  { sourceSection: 'Bible Story Books', title: 'Bible Stories - The First Father and Mother & Other Stories', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Bible Story Books shelf (classified under Religion/Bible Stories, not novels)' },

  // =========================================================================
  // 8. MODERN NOVELS AND AUTHORS (30 rows)
  // =========================================================================
  { sourceSection: 'Modern Novels & Authors', title: 'Close', author: 'Martina Cole', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Making Your Mind Up', author: 'Jill Mansell', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Charlie and the Chocolate Factory', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'You Can Win', author: 'Shiv Khera', ddc: '158.1', category: 'Others', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Matilda', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Skin and Other Stories', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: "George's Marvellous Medicine", author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Danny, the Champion of the World', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Boy: Tales of Childhood', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Charlie and the Great Glass Elevator', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Going Solo', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'The Complete Adventures of Charlie and Mr Willy Wonka', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Boy and Going Solo', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'The BFG', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'The Twits', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Desert Pursuit', author: 'Chris Ryan', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Close', author: 'Martina Cole', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'The Witches', author: 'Roald Dahl', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Key of Light', author: 'Nora Roberts', ddc: '813.54', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'The Ghost', author: 'Robert Harris', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Odd Thomas', author: 'Dean Koontz', ddc: '813.54', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Daring to Die', author: 'Nora Roberts', ddc: '813.54', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'A Game for Heroes', author: 'Jack Higgins', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Carolina Moon', author: 'Nora Roberts', ddc: '813.54', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Untouchable', author: 'Chris Ryan', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'The Waitress', author: '', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Remember When', author: 'Nora Roberts', ddc: '813.54', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Faces', author: 'Martina Cole', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'Broken', author: 'Martina Cole', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Modern Novels & Authors', title: 'The Snowman', author: 'Jo Nesbo', ddc: '839.823', category: 'Stories & Literature', language: 'English' },

  // =========================================================================
  // 9. CLASSIC LITERATURE AND CHILDREN'S STORIES (40 rows)
  // =========================================================================
  { sourceSection: "Classic Literature & Children's Stories", title: 'The Hound of the Baskervilles', author: 'Sir Arthur Conan Doyle', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'David Copperfield', author: 'Charles Dickens', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'The Adventures of Huckleberry Finn', author: 'Mark Twain', ddc: '813.4', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Bleak House', author: 'Charles Dickens', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'A Dog of Flanders', author: 'Ouida', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'The Coral Islands', author: 'R. M. Ballantyne', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'David Copperfield', author: 'Charles Dickens', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Tales of Terror and Mystery', author: 'Sir Arthur Conan Doyle', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Australian Legendary Tales', author: 'K. Langloh Parker', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'The Story of Doctor Dolittle', author: 'Hugh Lofting', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Treasure Island', author: 'Robert Louis Stevenson', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'World Famous Adventure Stories', author: '', ddc: '823.08', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Vikram - Betal Stories', author: '', ddc: '894.814', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Black Beauty', author: 'Anna Sewell', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'The Adventures of Puss in Boots', author: '', ddc: '398.2', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: "Treasury of Children's Stories", author: '', ddc: '823.08', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'The Jungle Book', author: 'Rudyard Kipling', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Just So Stories', author: 'Rudyard Kipling', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'The Magic Ear Rings', author: '', ddc: '398.2', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: '20,000 Leagues Under the Sea', author: 'Jules Verne', ddc: '843.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: "Gulliver's Travels", author: 'Jonathan Swift', ddc: '823.5', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Alice in Wonderland', author: 'Lewis Carroll', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Folk Tales', author: '', ddc: '398.2', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Treasure Island', author: 'Robert L. Stevenson', ddc: '823.8', category: 'Stories & Literature', language: 'English', notes: 'Supplied author variant: Robert L. Stevenson — verify if distinct edition or duplicate copy' },
  { sourceSection: "Classic Literature & Children's Stories", title: "Gulliver's Travels", author: 'Jonathan Swift', ddc: '823.5', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Wisdom Stories for the Young', author: '', ddc: '398.2', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Alice in Wonderland', author: 'Lewis Carroll', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: "Herman Melville's Tales of Magic and Mystery", author: '', ddc: '813.3', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Bedtime Stories', author: '', ddc: '398.2', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Robinson Crusoe', author: 'Daniel Defoe', ddc: '823.5', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: "Grandma's Tales", author: '', ddc: '398.2', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Sleeping Beauty and Other Stories', author: '', ddc: '398.2', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Stories for the Young', author: '', ddc: '823.08', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'World Famous Adventure Stories', author: '', ddc: '823.08', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'A Journey to the Centre of the Earth', author: 'Jules Verne', ddc: '843.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'The Invisible Man', author: 'H. G. Wells', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Thrilling Stories', author: '', ddc: '823.08', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Illustrated Classic Stories - Book 1', author: '', ddc: '823.08', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'The Wizard of Oz', author: 'L. Frank Baum', ddc: '813.4', category: 'Stories & Literature', language: 'English' },
  { sourceSection: "Classic Literature & Children's Stories", title: 'Stories of Sinhasan Battisi', author: '', ddc: '894.814', category: 'Stories & Literature', language: 'English' },

  // =========================================================================
  // 10. ADDITIONAL BIBLE STORIES SHELF (1 row)
  // =========================================================================
  { sourceSection: 'Additional Bible Stories Shelf', title: 'Bible Stories for Children', author: '', ddc: '220.95', category: 'Others', language: 'English', notes: 'Additional Bible Stories shelf — verify copy relationship with main Bible Story Books shelf' },

  // =========================================================================
  // 11. ADDITIONAL NOVELS AND STORIES SHELF (14 rows)
  // =========================================================================
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'Black Beauty', author: 'Anna Sewell', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'The Second Jungle Book', author: 'Rudyard Kipling', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'The Blue Umbrella', author: 'Ruskin Bond', ddc: '823.914', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'Where West Meets East: A Trip to Turkey and Jordan', author: '', ddc: '915.6', category: 'History', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'Treasure Island', author: 'Robert Louis Stevenson', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'The Children of the New Forest', author: 'Captain Marryat', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'What Katy Did', author: 'Susan Coolidge', ddc: '813.4', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'Ghost Stories', author: '', ddc: '823.08', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'The Real Life Encounters with Ghosts and Spirits', author: '', ddc: '133.1', category: 'Others', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'Robin Hood', author: '', ddc: '823.8', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'The Adventures of Tom Sawyer', author: 'Mark Twain', ddc: '813.4', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: '44 Fantasy Stories', author: '', ddc: '823.08', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: '101 Stories of Grandmother', author: '', ddc: '398.2', category: 'Stories & Literature', language: 'English' },
  { sourceSection: 'Additional Novels & Stories Shelf', title: 'Jungle Stories', author: '', ddc: '823.08', category: 'Stories & Literature', language: 'English' },
];
