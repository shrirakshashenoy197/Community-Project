# St. Dominic's Digital Library

**Tagline:** *Discover. Read. Share.*  
**Institution:** St. Dominic's School, Bantwal, Karnataka, India

A digital public library catalogue, circulation desk, book exchange portal, and analytics tool built to digitize and support the management of St. Dominic's School's ~5,000 manual book register records.

## Key Features

- **Home / Dashboard:** Real computed totals (unique registered titles, verified physical copies, available vs. issued copies, registered members, pending returns), quick search, recently added books, category summary, and digitization progress notice.
- **Unique-Title Book Catalogue:** Instant client-side search (Title, Author, Book ID, Accession Number, DDC), filtering by Category, Availability, and Verification Status, sorting, and inline category editing in Demo Admin mode.
- **Book Details & Physical Copy Inventory:** Separates unique book titles from individual physical copies (`PhysicalCopy`) so multi-copy titles track individual accession numbers and conditions accurately. Titles without verified copy counts are explicitly marked `"Availability not verified"` and blocked from accidental issuing.
- **Issue & Return Circulation:** Issue verified available copies to registered students, set due dates, track overdue loans, search borrowing records, and record returns.
- **Book Exchange & Donation Hub:** Students can submit book exchange or donation proposals, tracked separately from the official library register, with librarian approval/rejection/completion controls.
- **Students / Members Directory:** Add and edit student members, search members, and inspect active loans and borrowing history.
- **Admin Dashboard & CSV Importer:** Demo Administrator toggle, Add/Edit/Delete books (with confirmation dialogs), CSV export, and a smart CSV / Word-table paste importer that excludes placeholder rows and deduplicates titles.
- **Reports & Analytics:** Category distribution chart, verified available vs. issued copy breakdown, most frequently borrowed books, active & overdue loans, newly added titles, and exchange summary.

## Local Installation & Execution

This application runs completely locally in the browser with `localStorage` persistence—no API keys or paid services are required.

```bash
# 1. Install dependencies
npm install

# 2. Start the development server on port 3000
npm run dev

# 3. Build for production
npm run build
```

## Importing `St_Dominics_Expanded_Working_List_381_Rows.docx`

To avoid silently skipping rows or misreading Word XML formatting:

1. Open `St_Dominics_Expanded_Working_List_381_Rows.docx` in Microsoft Word, LibreOffice Writer, or Google Docs.
2. Either **select and copy the table** directly to your clipboard, or paste it into Excel/Google Sheets and save as **CSV (UTF-8)**.
3. In the app, open **Admin Dashboard → Import CSV / Table** (or click **Import CSV** in the Catalogue), paste the table or upload the `.csv` file, verify the column mapping and audit preview, and click **Import**.
4. Placeholder/blank rows are automatically excluded, duplicate titles are merged without inflating the unique-title count, and missing author/accession/DDC fields remain honestly labelled `"Not available"`.
