import { BookCategory, VerificationStatus } from '../types/library';

export interface Supplied135BookRow {
  bookNumber: number;
  title: string;
  author: string;
  ddc: string;
  category: BookCategory;
  publisher: string;
  series: string;
  verificationStatus: VerificationStatus;
  sourceSection: string;
  notes?: string;
}

export const CATALOGUE_135_MIGRATION_FLAG_KEY =
  'st_dominics_catalogue_135_migration_v2_done';
export const CATALOGUE_135_MIGRATION_VERSION = '2026-11-30-135-catalogue-v2';

type RawTuple = [
  bookNumber: number,
  title: string,
  author: string,
  ddc: string,
  category: BookCategory,
  publisher: string,
  series: string,
  sourceSection: string,
  notes?: string,
];

function buildRow([
  bookNumber,
  title,
  author,
  ddc,
  category,
  publisher,
  series,
  sourceSection,
  notes,
]: RawTuple): Supplied135BookRow {
  const isIncompleteTitle =
    title.includes('...') || title.toLowerCase() === 'unreadable title';

  let verificationStatus: VerificationStatus = 'Provisional';
  if (isIncompleteTitle) {
    verificationStatus = 'Title to be confirmed';
  } else if (!ddc.trim()) {
    verificationStatus = 'DDC to be confirmed';
  } else if (author === 'Author to be confirmed') {
    verificationStatus = 'Author to be confirmed';
  }

  return {
    bookNumber,
    title,
    author,
    ddc,
    category,
    publisher,
    series,
    verificationStatus,
    sourceSection,
    notes:
      notes ||
      (isIncompleteTitle && !ddc.trim()
        ? 'Incomplete title & DDC blank — verify against physical book.'
        : 'Recommended / provisional DDC until checked against physical book.'),
  };
}

const RAW_135_TUPLES: RawTuple[] = [
  // Books 1–36: Science and SCI-HI series
  [1, 'Electricity', 'Author to be confirmed', '537', 'Science', '', '', 'Science and SCI-HI series'],
  [2, 'Begin With Science', 'Author to be confirmed', '500', 'Science', '', 'Begin With Science', 'Science and SCI-HI series'],
  [3, "Isaac Asimov's 21st Century Library of the Universe - The Moon", 'Isaac Asimov', '523.3', 'Science', '', "Isaac Asimov's 21st Century Library of the Universe", 'Science and SCI-HI series'],
  [4, "Isaac Asimov's 21st Century Library of the Universe - Mars", 'Isaac Asimov', '523.4', 'Science', '', "Isaac Asimov's 21st Century Library of the Universe", 'Science and SCI-HI series'],
  [5, "Isaac Asimov's 21st Century Library of the Universe - The Moon", 'Isaac Asimov', '523.3', 'Science', '', "Isaac Asimov's 21st Century Library of the Universe", 'Science and SCI-HI series', 'Separate copy / edition (Book No. 5); kept independent from Book No. 3.'],
  [6, 'The Properties of Elements and Compounds', 'Author to be confirmed', '546', 'Science', '', '', 'Science and SCI-HI series'],
  [7, 'Forms of Energy', 'Anna Claybourne (provisional)', '531.6', 'Science', '', '', 'Science and SCI-HI series'],
  [8, 'The Reactions of Metals', 'Roberta Baxter (provisional)', '546.3', 'Science', '', '', 'Science and SCI-HI series'],
  [9, 'Classification of Animals', 'Casey Rand (provisional)', '590', 'Science', '', '', 'Science and SCI-HI series'],
  [10, 'Forces and Motion', 'Author to be confirmed', '531', 'Science', '', '', 'Science and SCI-HI series'],
  [11, "Earth's Biomes", 'Donna Latham (provisional)', '577.8', 'Science', '', '', 'Science and SCI-HI series'],
  [12, 'Light and Sound', 'Eve Hartman and Wendy Meshbesher (provisional)', '530', 'Science', '', '', 'Science and SCI-HI series'],
  [13, 'Exploring Space', 'Author to be confirmed', '629.4', 'Science', '', '', 'Science and SCI-HI series'],
  [14, 'Mixtures and Solutions', 'Carol Ballard (provisional)', '541.3', 'Science', '', '', 'Science and SCI-HI series'],
  [15, 'Cell Function and Specialization', 'Author to be confirmed', '571.6', 'Science', '', '', 'Science and SCI-HI series'],
  [16, "That's How Mysterious Events Occur", 'Rekha Shipurkar (provisional)', '001.9', 'General Knowledge & Quiz', '', '', 'Science and SCI-HI series'],
  [17, 'The Particle Model of Matter', 'Author to be confirmed', '530', 'Science', '', '', 'Science and SCI-HI series'],
  [18, "That's How Things Happen", 'Arshi Ahmad (provisional)', '500', 'Science', '', '', 'Science and SCI-HI series'],
  [19, "That's How Things Work", 'Arshi Ahmad (provisional)', '600', 'Science', '', '', 'Science and SCI-HI series'],
  [20, 'Respiration and Photosynthesis', 'Author to be confirmed', '571.4', 'Science', '', '', 'Science and SCI-HI series'],
  [21, 'Health and Wellness', 'Eve Hartman and Wendy Meshbesher (provisional)', '613', 'Science', '', '', 'Science and SCI-HI series'],
  [22, 'Magnetism and Electromagnets', 'Author to be confirmed', '538', 'Science', '', '', 'Science and SCI-HI series'],
  [23, 'Chemical Reactions', 'Eve Hartman and Wendy Meshbesher (provisional)', '541.3', 'Science', '', '', 'Science and SCI-HI series'],
  [24, 'Ecology', 'Donna Latham (provisional)', '577', 'Science', '', '', 'Science and SCI-HI series'],
  [25, 'The Role of Genes', 'Author to be confirmed', '576.5', 'Science', '', '', 'Science and SCI-HI series'],
  [26, 'Electrical Circuits and Currents', 'Author to be confirmed', '537', 'Science', '', '', 'Science and SCI-HI series'],
  [27, 'My World of Science - Human Growth', 'Angela Royston (series attribution)', '612.6', 'Science', '', 'My World of Science', 'Science and SCI-HI series'],
  [28, 'Science Ethics and Controversies', 'Author to be confirmed', '174', 'Science', '', '', 'Science and SCI-HI series'],
  [29, "That's How Strange Creatures Live", 'Rekha Shipurkar (provisional)', '590', 'Science', '', '', 'Science and SCI-HI series'],
  [30, "That's How Things Travel", 'R. P. Subramanian (provisional)', '380', 'Social Science', '', '', 'Science and SCI-HI series'],
  [31, 'Minerals, Rocks, and Soil', 'Author to be confirmed', '549', 'Science', '', '', 'Science and SCI-HI series'],
  [32, 'Changing Life on Earth', 'Author to be confirmed', '576.8', 'Science', '', '', 'Science and SCI-HI series'],
  [33, 'Single-Celled Organisms', 'Author to be confirmed', '579', 'Science', '', '', 'Science and SCI-HI series'],
  [34, 'Human Reproduction', 'Author to be confirmed', '612.6', 'Science', '', '', 'Science and SCI-HI series'],
  [35, 'Earth and the Solar System', 'Author to be confirmed', '523', 'Science', '', '', 'Science and SCI-HI series'],
  [36, "Earth's Shifting Surface", 'Author to be confirmed', '551.2', 'Science', '', '', 'Science and SCI-HI series'],

  // Books 37–75: Science, environment and general knowledge
  [37, 'Megastructures - The Bigger, The Better', 'Author to be confirmed', '624', 'Science', 'Kangaroo Kids Initiative', 'Brainworks', 'Science, environment and general knowledge'],
  [38, 'Choking Planet - Our Pollution Crisis', 'Author to be confirmed', '363.7', 'Social Science', 'Brainworks', 'Endangered Planet', 'Science, environment and general knowledge'],
  [39, 'Up in the Air! - A Story About Air Pollution', 'Tristan A. Smith', '363.739', 'Social Science', 'Environmental Science Series', 'Get Green Get Science', 'Science, environment and general knowledge'],
  [40, 'Sun - The Great Ball of Fire', 'Author to be confirmed', '523.7', 'Science', 'Pearson Longman', 'Know All About', 'Science, environment and general knowledge'],
  [41, 'The Amazing Journey of a Glass Marble', 'Author to be confirmed', '666.1', 'Science', 'Pearson Longman', 'From Nature To Your Home', 'Science, environment and general knowledge'],
  [42, 'The Amazing Journey of a Woollen Mittens', 'Author to be confirmed', '677.3', 'Science', 'Pearson Longman', 'From Nature To Your Home', 'Science, environment and general knowledge'],
  [43, 'Our Green Power! - A Story About Renewable Energy', 'Tristan A. Smith', '333.79', 'Social Science', 'Environmental Science Series', 'Get Green Get Science', 'Science, environment and general knowledge'],
  [44, 'The Amazing Journey of a Soda Can', 'Author to be confirmed', '672', 'Science', 'Pearson Longman', 'From Nature To Your Home', 'Science, environment and general knowledge'],
  [45, "That's How Things Began", 'R. P. Subramanian (provisional)', '500', 'Science', '', '', 'Science, environment and general knowledge'],
  [46, 'My World of Science - Conductors and Insulators', 'Angela Royston (series attribution)', '537', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [47, 'My World of Science - Transparent and Opaque', 'Angela Royston (series attribution)', '535', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [48, 'Begin With Science - 5 - Wonder Kids', 'Author to be confirmed', '500', 'Science', 'Wonder Kids', 'Begin With Science', 'Science, environment and general knowledge'],
  [49, 'My World of Science - Natural and Man-Made', 'Angela Royston (series attribution)', '500', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [50, 'My World of Science - Sound and Hearing', 'Angela Royston (series attribution)', '534', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [51, 'My World of Science - Magnets', 'Angela Royston (series attribution)', '538', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [52, 'My World of Science - Solids, Liquids, and Gases', 'Angela Royston (series attribution)', '530', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [53, 'My World of Science - Magnetic and Non-Magnetic', 'Angela Royston (series attribution)', '538', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [54, 'My World of Science - Hot and Cold', 'Angela Royston (series attribution)', '536', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [55, 'My World of Science - Using Electricity', 'Angela Royston (series attribution)', '537', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [56, 'My World of Science - Heavy and Light', 'Angela Royston (series attribution)', '531', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [57, 'My World of Science - Colour', 'Angela Royston (series attribution)', '535', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [58, 'My World of Science - Forces and Motion', 'Angela Royston (series attribution)', '531', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [59, 'My World of Science - Shiny and Dull', 'Angela Royston (series attribution)', '535', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [60, 'My World of Science - Living and Non-Living', 'Angela Royston (series attribution)', '570', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [61, 'My World of Science - Soft and Hard', 'Angela Royston (series attribution)', '530', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [62, 'My World of Science - Smooth and Rough', 'Angela Royston (series attribution)', '530', 'Science', '', 'My World of Science', 'Science, environment and general knowledge'],
  [63, 'Hydro Power', 'Author to be confirmed', '621.312', 'Science', '', '', 'Science, environment and general knowledge'],
  [64, 'Environment - Know About Science', 'Author to be confirmed', '577', 'Science', 'Dreamland', 'Know About Science', 'Science, environment and general knowledge'],
  [65, 'Wind - The Air in a Hurry!', 'Author to be confirmed', '551.5', 'Science', 'Pearson Longman', 'Know All About', 'Science, environment and general knowledge'],
  [66, 'Professions', 'Author to be confirmed', '331.7', 'Social Science', '', '', 'Science, environment and general knowledge'],
  [67, 'The Solar System', 'Author to be confirmed', '523', 'Science', '', 'The Solar System', 'Science, environment and general knowledge'],
  [68, 'Nature Window - 1', 'Author to be confirmed', '508', 'Science', '', 'Nature Window', 'Science, environment and general knowledge'],
  [69, 'Nature Window - 2', 'Author to be confirmed', '508', 'Science', '', 'Nature Window', 'Science, environment and general knowledge'],
  [70, 'Nature Window - 3', 'Author to be confirmed', '508', 'Science', '', 'Nature Window', 'Science, environment and general knowledge'],
  [71, 'Nature Window - 4', 'Author to be confirmed', '508', 'Science', '', 'Nature Window', 'Science, environment and general knowledge'],
  [72, 'Nature Window - 5', 'Author to be confirmed', '508', 'Science', '', 'Nature Window', 'Science, environment and general knowledge'],
  [73, 'Begin With Science - 1', 'Author to be confirmed', '500', 'Science', '', 'Begin With Science', 'Science, environment and general knowledge'],
  [74, 'Begin With Science - 2', 'Author to be confirmed', '500', 'Science', '', 'Begin With Science', 'Science, environment and general knowledge'],
  [75, 'Begin With Science - 3', 'Author to be confirmed', '500', 'Science', '', 'Begin With Science', 'Science, environment and general knowledge'],

  // Books 76–105: Science and Kingfisher series
  [76, 'Birds', 'Author to be confirmed', '598', 'Science', '', '', 'Science and Kingfisher series'],
  [77, 'Science Fiction Stories', 'Author to be confirmed', '808.83', 'Stories & Literature', '', '', 'Science and Kingfisher series'],
  [78, '1000 Fantastic Earth Science Facts', 'Author to be confirmed', '550', 'Science', '', '', 'Science and Kingfisher series'],
  [79, '8000 Things You Should Know', 'Belinda Gallagher (provisional)', '030', 'General Knowledge & Quiz', '', '', 'Science and Kingfisher series'],
  [80, '8000 Awesome Things You Should Know', 'Belinda Gallagher (provisional)', '030', 'General Knowledge & Quiz', '', '', 'Science and Kingfisher series'],
  [81, 'Junior Encyclopedia', 'Author to be confirmed', '030', 'Reference Books', '', '', 'Science and Kingfisher series'],
  [82, 'Natural World', 'Author to be confirmed', '508', 'Science', '', '', 'Science and Kingfisher series'],
  [83, 'My First Question and Answer Book', 'Author to be confirmed', '030', 'Reference Books', '', '', 'Science and Kingfisher series'],
  [84, 'The Living World', 'Author to be confirmed', '570', 'Science', '', '', 'Science and Kingfisher series'],
  [85, 'Why Onions Cry - Peek Into An Onion', 'Author to be confirmed', '635.3', 'Science', '', '', 'Science and Kingfisher series'],
  [86, 'Big Cats - Cheetahs', 'Author to be confirmed', '599.75', 'Science', '', '', 'Science and Kingfisher series'],
  [87, 'World-Renowned Scientists', 'Author to be confirmed', '509.2', 'Science', '', '', 'Science and Kingfisher series'],
  [88, 'World-Renowned Scientists - Second copy', 'Author to be confirmed', '509.2', 'Science', '', '', 'Science and Kingfisher series', 'Second copy recorded as Book No. 88.'],
  [89, 'Albert Einstein - Prism', 'Author to be confirmed', '925', 'History', '', 'Prism', 'Science and Kingfisher series'],
  [90, 'Isaac Newton - Prism', 'Author to be confirmed', '925', 'History', '', 'Prism', 'Science and Kingfisher series'],
  [91, 'The Telephone Rings', 'Richard Head', '621.385', 'Science', '', 'Kingfisher', 'Science and Kingfisher series'],
  [92, 'Magicians Have Horns', 'Rod Theodorou', '591.6', 'Science', '', 'Kingfisher', 'Science and Kingfisher series'],
  [93, 'Caterpillars Eat So Much', 'Belinda Weber', '595.78', 'Science', '', 'Kingfisher', 'Science and Kingfisher series'],
  [94, 'The ... Leaves', 'Andrew Charman', '580', 'Science', '', 'Kingfisher', 'Science and Kingfisher series', 'Partial title preserved verbatim — verify full title on physical cover/title page.'],
  [95, 'Stars Twinkle', 'Jackie Gaff', '523', 'Science', '', 'Kingfisher', 'Science and Kingfisher series'],
  [96, 'Records Are Broken', 'Simon Adams', '796', 'General Knowledge & Quiz', '', 'Kingfisher', 'Science and Kingfisher series'],
  [97, '... Are ... Down', 'Jackie Gaff', '', 'Others', '', 'Kingfisher', 'Science and Kingfisher series'],
  [98, '... Hand On Top', 'Jackie Gaff', '', 'Others', '', 'Kingfisher', 'Science and Kingfisher series'],
  [99, 'The Sun Rises', 'Jackie Gaff', '523.7', 'Science', '', 'Kingfisher', 'Science and Kingfisher series'],
  [100, '... Wear Shoes', 'Jackie Gaff', '', 'Others', '', 'Kingfisher', 'Science and Kingfisher series'],
  [101, '... Mean Shoes', 'Jackie Gaff', '', 'Others', '', 'Kingfisher', 'Science and Kingfisher series'],
  [102, 'Unreadable title', 'Deborah Chancellor', '', 'Others', '', 'Kingfisher', 'Science and Kingfisher series'],
  [103, 'Unreadable title', 'Sean Callery', '', 'Others', '', 'Kingfisher', 'Science and Kingfisher series'],
  [104, 'Columbus Crossed The Ocean', 'Rosie Greenwood', '970.01', 'History', '', 'Kingfisher', 'Science and Kingfisher series'],
  [105, 'The Dodo Is Dead', 'Andrew Charman', '598.47', 'Science', '', 'Kingfisher', 'Science and Kingfisher series'],

  // Books 106–135: Children's books, biographies and science
  [106, 'How Do Crocodiles Clean Their Teeth?', 'Author to be confirmed', '597.98', 'Science', '', '', "Children's books, biographies and science"],
  [107, 'Marie Curie - Great Humans Who Changed The World', 'Author to be confirmed', '925', 'History', '', 'Great Humans Who Changed The World', "Children's books, biographies and science"],
  [108, 'What Are Bacteria, Viruses, Fungi?', 'Author to be confirmed', '579', 'Science', '', '', "Children's books, biographies and science"],
  [109, 'The North Wind and the Sun', 'Author to be confirmed', '398.2', 'Stories & Literature', '', '', "Children's books, biographies and science"],
  [110, 'Albert Einstein - Great Humans Who Changed The World', 'Author to be confirmed', '925', 'History', '', 'Great Humans Who Changed The World', "Children's books, biographies and science"],
  [111, "Go Green - Let's Stop Global Warming", 'Author to be confirmed', '363.738', 'Social Science', '', '', "Children's books, biographies and science"],
  [112, '5 Steps to Detect and Manage a Heart Attack', 'Dr. Anjali Arora', '616.1', 'Science', '', '', "Children's books, biographies and science"],
  [113, 'When Do Frogs Blink?', 'Author to be confirmed', '597.8', 'Science', '', '', "Children's books, biographies and science"],
  [114, 'My Picture Book of Birds - Purple Turtle', 'Author to be confirmed', '598', 'Science', '', 'Purple Turtle', "Children's books, biographies and science"],
  [115, "It's Me... An Elephant", 'Author to be confirmed', '599.67', 'Science', '', "It's Me...", "Children's books, biographies and science"],
  [116, 'How Are Candies Made?', 'Author to be confirmed', '664.1', 'Science', '', '', "Children's books, biographies and science"],
  [117, 'The Universe', 'Author to be confirmed', '523.1', 'Science', '', '', "Children's books, biographies and science"],
  [118, "It's Me... A Horse", 'Author to be confirmed', '599.6', 'Science', '', "It's Me...", "Children's books, biographies and science"],
  [119, 'James Watt', 'Author to be confirmed', '926', 'History', '', '', "Children's books, biographies and science"],
  [120, 'Why Do Some People Snore?', 'Author to be confirmed', '612.2', 'Science', '', '', "Children's books, biographies and science"],
  [121, 'The Sun - The Solar System', 'Author to be confirmed', '523.7', 'Science', '', 'The Solar System', "Children's books, biographies and science"],
  [122, "It's Me... A Pig", 'Author to be confirmed', '599.6', 'Science', '', "It's Me...", "Children's books, biographies and science"],
  [123, "It's Me... A Lion", 'Author to be confirmed', '599.75', 'Science', '', "It's Me...", "Children's books, biographies and science"],
  [124, "It's Me... A Bear", 'Author to be confirmed', '599.78', 'Science', '', "It's Me...", "Children's books, biographies and science"],
  [125, "It's Me... A Rabbit", 'Author to be confirmed', '599.3', 'Science', '', "It's Me...", "Children's books, biographies and science"],
  [126, 'Renewable Energy', 'Author to be confirmed', '333.79', 'Social Science', '', '', "Children's books, biographies and science"],
  [127, 'When Was The Sun Born?', 'Author to be confirmed', '523.7', 'Science', '', '', "Children's books, biographies and science"],
  [128, "It's Me... An Owl", 'Author to be confirmed', '598.9', 'Science', '', "It's Me...", "Children's books, biographies and science"],
  [129, "What Makes My Heart Go 'Lub-Dub'?", 'Author to be confirmed', '612.1', 'Science', '', '', "Children's books, biographies and science"],
  [130, 'When Was The Selfie Stick Invented?', 'Author to be confirmed', '609', 'Science', '', '', "Children's books, biographies and science"],
  [131, 'Why Do I See A Bunny On The Moon?', 'Author to be confirmed', '523.3', 'Science', '', '', "Children's books, biographies and science"],
  [132, "It's Me... A Snake", 'Author to be confirmed', '597.96', 'Science', '', "It's Me...", "Children's books, biographies and science"],
  [133, 'Professions - Astronaut', 'Author to be confirmed', '629.45', 'Science', '', '', "Children's books, biographies and science"],
  [134, 'The Solar System - Sky', 'Author to be confirmed', '523.1', 'Science', '', 'The Solar System', "Children's books, biographies and science"],
  [135, 'The Solar System - Planets', 'Author to be confirmed', '523.2', 'Science', '', 'The Solar System', "Children's books, biographies and science"],
];

export const SUPPLIED_135_CATALOGUE_RECORDS: Supplied135BookRow[] =
  RAW_135_TUPLES.map(buildRow);
