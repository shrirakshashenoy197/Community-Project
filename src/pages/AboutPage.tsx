import React, { useState } from 'react';
import { BookOpen, Download, FileSpreadsheet, Library, Users } from 'lucide-react';
import { CsvImportModal } from '../components/CsvImportModal';
import { useLibrary } from '../context/LibraryContext';
import { downloadTextFile } from '../utils/csvExporter';
import { SAMPLE_CSV_TEMPLATE } from '../utils/csvImporter';

export const AboutPage: React.FC = () => {
  const { state, navigateTo } = useLibrary();
  const [importOpen, setImportOpen] = useState(false);

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Institutional Banner */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 sm:p-8">
        <p className="text-xs font-medium tracking-wide text-[#0D7377]">
          Community Digitization Initiative · Bantwal, Karnataka
        </p>
        <h2 className="mt-2 font-serif text-2xl font-bold text-[#0F2342] sm:text-3xl">
          St. Dominic&apos;s Digital Library
        </h2>
        <p className="mt-1 font-serif text-base italic text-slate-600">
          Discover. Read. Share.
        </p>

        <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-700">
          <p>
            <strong>St. Dominic&apos;s School, Bantwal</strong> maintains an active school library
            with approximately <strong>5,000 physical book records</strong> recorded historically
            through manual register entries. Following our visit to the school library and
            permission from the school administration, this community project was built to help
            students discover books easily and support the librarian in managing circulation,
            categories, and book exchanges digitally.
          </p>
          <p>
            <strong>Initial Digitization Phase:</strong> Converting thousands of handwritten and
            typed register entries requires careful verification. This application does not claim
            that all 5,000 books have already been digitized—the digital catalogue reflects only
            the verified records imported and checked so far (currently{' '}
            <span className="font-mono font-semibold text-[#0F2342] tabular-nums">
              {state.books.length}
            </span>{' '}
            unique titles in this browser&apos;s local catalogue).
          </p>
        </div>
      </section>

      {/* Core Pillars */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E6E1D6] bg-white p-5">
          <BookOpen className="h-5 w-5 text-[#0D7377]" />
          <h3 className="mt-3 font-serif text-base font-bold text-[#0F2342]">
            1. Discover Books
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Students can search instantly by title, author, DDC classification, accession number,
            or subject category—including Kannada literature and reference collections.
          </p>
        </div>

        <div className="rounded-xl border border-[#E6E1D6] bg-white p-5">
          <Library className="h-5 w-5 text-[#0D7377]" />
          <h3 className="mt-3 font-serif text-base font-bold text-[#0F2342]">
            2. Manage Circulation
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Unique titles are tracked separately from individual physical copies so issuing and
            returning books updates copy-level availability accurately.
          </p>
        </div>

        <div className="rounded-xl border border-[#E6E1D6] bg-white p-5">
          <Users className="h-5 w-5 text-[#0D7377]" />
          <h3 className="mt-3 font-serif text-base font-bold text-[#0F2342]">
            3. Share &amp; Exchange
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Students can propose book exchanges or donations for librarian review, kept cleanly
            separate from the school&apos;s official accession register.
          </p>
        </div>
      </section>

      {/* Working List Conversion & Import Workflow */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 sm:p-8 space-y-4">
        <h3 className="font-serif text-xl font-bold text-[#0F2342]">
          Converting the Working List (.docx) into the Digital Catalogue
        </h3>
        <p className="text-sm leading-relaxed text-slate-600">
          Because Word (<span className="font-mono">.docx</span>) working lists can contain
          placeholder rows, merged cells, or incomplete register lines, this system uses a
          transparent CSV &amp; table import workflow so no records are silently dropped or invented:
        </p>

        <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>
            Open <span className="font-mono text-xs">St_Dominics_Expanded_Working_List_381_Rows.docx</span> in
            Microsoft Word, LibreOffice Writer, or Google Docs.
          </li>
          <li>
            Either <strong>select and copy the table</strong> directly to your clipboard, or copy it
            into Excel / Google Sheets and choose <strong>File → Save As → CSV (UTF-8)</strong>.
          </li>
          <li>
            Open the <strong>CSV Importer</strong> below. The importer automatically excludes blank
            or placeholder rows, deduplicates repeated titles, keeps missing fields marked as{' '}
            <em>&ldquo;Not available&rdquo;</em>, and tracks physical copy counts only when
            explicitly supported by the source.
          </li>
        </ol>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0D7377] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#0A5C60]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Open CSV / Table Importer
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile('st_dominics_import_template.csv', SAMPLE_CSV_TEMPLATE)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DCD6C8] bg-white px-4 py-2.5 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4]"
          >
            <Download className="h-4 w-4 text-[#0D7377]" />
            Download CSV Template
          </button>
          <button
            type="button"
            onClick={() => navigateTo('catalogue')}
            className="text-xs font-medium text-[#0D7377] hover:underline"
          >
            Browse Catalogue →
          </button>
        </div>
      </section>

      <CsvImportModal isOpen={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
};
