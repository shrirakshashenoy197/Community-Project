import React, { useState } from 'react';
import {
  ArchiveRestore,
  CheckCircle2,
  CopyCheck,
  GitMerge,
  History,
  Layers,
  RefreshCw,
  ShieldAlert,
  Split,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { isDuplicatePairPendingVerification } from '../services/duplicateAuditService';
import { BookTitle, DuplicateReviewPair } from '../types/library';

interface DuplicateAuditPanelProps {
  compact?: boolean;
}

export const DuplicateAuditPanel: React.FC<DuplicateAuditPanelProps> = ({
  compact = false,
}) => {
  const {
    state,
    getBookAvailability,
    navigateTo,
    runDuplicateScan,
    approveDuplicateMerge,
    rejectDuplicatePair,
    createBackupNow,
    restoreBackupSnapshot,
    requestConfirm,
  } = useLibrary();

  const [showAuditLog, setShowAuditLog] = useState(!compact);
  const [showBackups, setShowBackups] = useState(!compact);

  const pairs = state.duplicateReviewPairs || [];
  const pendingPairs = pairs.filter(isDuplicatePairPendingVerification);
  const resolvedPairs = pairs.filter((p) => !isDuplicatePairPendingVerification(p));
  const auditLogs = state.duplicateAuditLogs || [];
  const backups = state.backupSummaries || [];

  const removedEntriesCount = auditLogs.filter(
    (l) =>
      l.action === 'Consolidated Physical Copy' ||
      l.action === 'Removed Redundant Duplicate'
  ).length;

  const totalSuppliedRows = state.books.reduce(
    (sum, b) => sum + (b.sourceEntriesCount || 1),
    0
  );

  const renderSideCard = (book: BookTitle, roleLabel: string) => {
    const avail = getBookAvailability(book.id);
    return (
      <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-4 space-y-2.5">
        <div className="flex items-start justify-between gap-2 border-b border-[#E6E1D6] pb-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0D7377]">
              {roleLabel}
            </p>
            <button
              type="button"
              onClick={() => navigateTo('book-details', { bookId: book.id })}
              className="mt-0.5 text-left font-serif text-base font-bold text-[#0F2342] hover:text-[#0D7377] hover:underline"
            >
              {book.title}
            </button>
          </div>
          <span className="shrink-0 font-mono text-xs font-semibold text-[#0F2342] tabular-nums">
            {book.bookNumber ? `No. ${book.bookNumber} (#${book.id})` : `#${book.id}`}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          <div>
            <dt className="text-slate-500">Author</dt>
            <dd className="font-medium text-[#0F2342]">
              {book.author || 'Author to be confirmed'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">DDC Number</dt>
            <dd className="font-mono font-medium text-[#0F2342] tabular-nums">
              {book.ddc || 'To be confirmed'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">ISBN</dt>
            <dd className="font-mono text-slate-700 tabular-nums">
              {book.isbn || 'Not recorded'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Publisher / Series</dt>
            <dd className="text-slate-700">
              {[book.publisher, book.series].filter(Boolean).join(' · ') || 'Not recorded'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Edition / Year</dt>
            <dd className="text-slate-700">
              {[book.edition, book.publicationYear].filter(Boolean).join(' · ') ||
                'Not recorded'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Tracked Copies / Entries</dt>
            <dd className="font-mono text-slate-700 tabular-nums">
              {avail.trackedCopyRecords > 0
                ? `${avail.trackedCopyRecords} copy rows`
                : `${book.sourceEntriesCount} source entry`}
              {avail.accessionNumbers.length > 0
                ? ` (${avail.accessionNumbers.join(', ')})`
                : ''}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-slate-500">Shelf Section &amp; Notes</dt>
            <dd className="text-slate-700">
              {book.sourceSection || 'Main Register'}
              {book.notes ? ` — ${book.notes}` : ''}
            </dd>
          </div>
        </dl>
      </div>
    );
  };

  const confirmMerge = (
    pair: DuplicateReviewPair,
    master: BookTitle,
    duplicate: BookTitle,
    mergeMode: 'consolidate-physical-copy' | 'remove-redundant'
  ) => {
    const modeLabel =
      mergeMode === 'consolidate-physical-copy'
        ? 'Consolidate as Physical Copy & Remove Redundant Row'
        : 'Remove Redundant Duplicate Entry';
    requestConfirm({
      title: `${modeLabel}?`,
      message:
        mergeMode === 'consolidate-physical-copy'
          ? `A full recoverable backup will be saved first. Record #${duplicate.id}${
              duplicate.bookNumber ? ` (Book No. ${duplicate.bookNumber})` : ''
            } "${duplicate.title}" will be preserved as an additional physical copy under Master #${
              master.id
            }${master.bookNumber ? ` (Book No. ${master.bookNumber})` : ''}, all circulation references will be transferred, and the redundant row will be logged in the audit trail.`
          : `A full recoverable backup will be saved first. Redundant entry #${duplicate.id}${
              duplicate.bookNumber ? ` (Book No. ${duplicate.bookNumber})` : ''
            } "${duplicate.title}" will be safely removed after transferring any valid copies/transactions to Master #${
              master.id
            } and recording the removal in the audit log.`,
      confirmLabel:
        mergeMode === 'consolidate-physical-copy'
          ? 'Consolidate Copy & Merge'
          : 'Remove Duplicate Entry',
      destructive: false,
      onConfirm: () =>
        approveDuplicateMerge({
          masterBookId: master.id,
          duplicateBookId: duplicate.id,
          mergeMode,
          reason: pair.reason,
          pairId: pair.id,
        }),
    });
  };

  return (
    <section
      aria-label="Duplicate Detection, Manual Review & Recoverable Backups"
      className="rounded-xl border border-[#E6E1D6] bg-white p-6 space-y-6"
    >
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <CopyCheck className="h-5 w-5 text-[#0D7377]" />
            <h3 className="font-serif text-lg font-bold text-[#0F2342]">
              Duplicate Audit, Manual Review &amp; Backup Recovery
            </h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Physical copies and distinct editions are preserved automatically. Uncertain matches
            are flagged as <span className="font-semibold">Potential Duplicate – Manual Review</span>{' '}
            for side-by-side librarian verification before any merge.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={runDuplicateScan}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3.5 py-2 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#0D7377]" />
            Run Duplicate Scan
          </button>
          <button
            type="button"
            onClick={() => createBackupNow('Manual safety snapshot before shelf edits')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2342] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1B365D] whitespace-nowrap"
          >
            <ArchiveRestore className="h-3.5 w-3.5" />
            Create Backup Now
          </button>
        </div>
      </div>

      {/* Audit Summary Strip */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3">
          <dt className="text-[11px] text-slate-500">Catalogue Entries</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-[#0F2342] tabular-nums">
            {state.books.length}
          </dd>
          <p className="text-[11px] text-slate-500">{totalSuppliedRows} source rows tracked</p>
        </div>

        <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3">
          <dt className="text-[11px] text-slate-500">Consolidated Copy Entries</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-[#0D7377] tabular-nums">
            {state.copies.length}
          </dd>
          <p className="text-[11px] text-slate-500">Physical copy records preserved</p>
        </div>

        <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3">
          <dt className="text-[11px] text-slate-500">Awaiting Physical Verification</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-[#B45309] tabular-nums">
            {pendingPairs.length}
          </dd>
          <p className="text-[11px] text-slate-500">Pairs kept intact until shelf check</p>
        </div>

        <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3">
          <dt className="text-[11px] text-slate-500">Redundant Entries Removed</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-[#0F2342] tabular-nums">
            {removedEntriesCount}
          </dd>
          <p className="text-[11px] text-slate-500">Logged in audit trail with ID</p>
        </div>

        <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-3">
          <dt className="text-[11px] text-slate-500">Recoverable Backups</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-[#15803D] tabular-nums">
            {backups.length}
          </dd>
          <p className="text-[11px] text-slate-500">One-click snapshot restore</p>
        </div>
      </dl>

      {/* Pending Manual Review Pairs (Side-by-Side) */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[#0F2342]">
            <ShieldAlert className="h-4 w-4 text-[#B45309]" />
            Potential Duplicates – Manual Review ({pendingPairs.length})
          </h4>
          {resolvedPairs.length > 0 && (
            <span className="text-xs text-slate-500">
              {resolvedPairs.length} pair{resolvedPairs.length === 1 ? '' : 's'} already resolved
            </span>
          )}
        </div>

        {pendingPairs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#DCD6C8] bg-[#FAF8F4] p-6 text-center">
            <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-[#15803D]" />
            <p className="text-sm font-medium text-[#0F2342]">
              No pending potential duplicate pairs require review.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              All physical copies, multi-volume encyclopedia sets, and resolved records are accounted for.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pendingPairs.map((pair, idx) => {
              const bookA = state.books.find((b) => b.id === pair.primaryBookId);
              const bookB = state.books.find((b) => b.id === pair.candidateBookId);
              if (!bookA || !bookB) return null;

              return (
                <article
                  key={pair.id}
                  className="rounded-xl border border-[#EBD5A7] bg-white p-5 space-y-4"
                >
                  <div className="flex flex-col justify-between gap-2 border-b border-[#EFECE4] pb-3 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold text-[#92400E]">
                          Review Pair #{idx + 1} · {pair.matchType}
                        </p>
                        <span className="inline-flex items-center rounded bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#92400E] border border-[#F59E0B]/30">
                          {pair.status === 'Pending' ? 'Awaiting Physical Verification' : pair.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700">
                        <strong className="text-[#0F2342]">Why they appear similar:</strong>{' '}
                        {pair.reason}
                      </p>
                    </div>
                  </div>

                  {/* Side-by-Side Comparison */}
                  <div className="grid gap-4 lg:grid-cols-2">
                    {renderSideCard(bookA, 'Record A (Retained Master Candidate)')}
                    {renderSideCard(bookB, 'Record B (Comparison Candidate)')}
                  </div>

                  {/* Decision Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE4] pt-3">
                    <p className="text-[11px] text-slate-500">
                      Every merge saves an automatic recoverable backup first.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          confirmMerge(pair, bookA, bookB, 'consolidate-physical-copy')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7377] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0A5C60]"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        Merge as 2 Physical Copies (Keep Master #{bookA.id})
                      </button>

                      <button
                        type="button"
                        onClick={() => confirmMerge(pair, bookA, bookB, 'remove-redundant')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#F2C4C4] bg-[#FEF4F4] px-3.5 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FDE8E8]"
                      >
                        <GitMerge className="h-3.5 w-3.5" />
                        Remove Accidental Duplicate (#{bookB.id})
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          rejectDuplicatePair(
                            pair.id,
                            `Confirmed separate editions / distinct books (#${bookA.id} & #${bookB.id})`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3.5 py-2 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4]"
                      >
                        <Split className="h-3.5 w-3.5" />
                        Keep Both Separate
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Audit Log & Backups Toggles */}
      <div className="flex flex-wrap items-center gap-3 border-t border-[#EFECE4] pt-4">
        <button
          type="button"
          onClick={() => setShowAuditLog((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2342] hover:text-[#0D7377]"
        >
          <History className="h-4 w-4 text-[#0D7377]" />
          {showAuditLog ? 'Hide' : 'Show'} Duplicate Removal &amp; Audit Log ({auditLogs.length})
        </button>

        <button
          type="button"
          onClick={() => setShowBackups((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2342] hover:text-[#0D7377]"
        >
          <ArchiveRestore className="h-4 w-4 text-[#0D7377]" />
          {showBackups ? 'Hide' : 'Show'} Recoverable Backups ({backups.length})
        </button>
      </div>

      {/* Duplicate Removal Audit Log */}
      {showAuditLog && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Duplicate Audit &amp; Safe Removal Log
          </h4>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No duplicate audit actions recorded yet.</p>
          ) : (
            <div className="max-h-72 overflow-auto rounded-lg border border-[#EFECE4]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-[#E6E1D6] bg-[#FAF8F4] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Date &amp; Time</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Master Record</th>
                    <th className="px-3 py-2">Removed / Compared Record</th>
                    <th className="px-3 py-2">Copies / Loans</th>
                    <th className="px-3 py-2">Backup ID &amp; Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAF8F4]/70">
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 font-semibold text-[#0F2342] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-3 py-2">
                        {log.masterBookId > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigateTo('book-details', { bookId: log.masterBookId })
                            }
                            className="text-left font-medium text-[#0D7377] hover:underline"
                          >
                            #{log.masterBookId}
                            {log.masterBookNumber ? ` (No. ${log.masterBookNumber})` : ''} —{' '}
                            {log.masterBookTitle}
                          </button>
                        ) : (
                          <span className="text-slate-600">{log.masterBookTitle}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {log.removedBookId ? (
                          <span>
                            ID #{log.removedBookId}
                            {log.removedBookNumber ? ` (No. ${log.removedBookNumber})` : ''} —{' '}
                            {log.removedBookTitle}
                            {log.removedBookDdc ? ` [DDC ${log.removedBookDdc}]` : ''}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                        {log.preservedPhysicalCopies} copies · {log.updatedTransactionsCount} loans
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {log.backupId ? (
                          <span className="mr-1.5 font-mono text-[11px] font-semibold text-[#0F2342]">
                            [{log.backupId}]
                          </span>
                        ) : null}
                        {log.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Recoverable Backups Table */}
      {showBackups && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Recoverable Snapshots (Saved Prior to Deletions &amp; Merges)
          </h4>
          {backups.length === 0 ? (
            <p className="text-xs text-slate-500">
              No backup snapshots stored yet. Click &ldquo;Create Backup Now&rdquo; to save a recovery point.
            </p>
          ) : (
            <div className="divide-y divide-[#EFECE4] rounded-lg border border-[#EFECE4]">
              {backups.map((bkp) => (
                <div
                  key={bkp.id}
                  className="flex flex-col justify-between gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-mono font-semibold text-[#0F2342]">
                      {bkp.id}{' '}
                      <span className="ml-2 font-sans font-normal text-slate-500">
                        ({new Date(bkp.createdAt).toLocaleString()})
                      </span>
                    </p>
                    <p className="mt-0.5 text-slate-600">
                      {bkp.reason} ·{' '}
                      <span className="font-mono tabular-nums">
                        {bkp.bookCount} books · {bkp.copyCount} physical copy entries ·{' '}
                        {bkp.transactionCount} loans
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      requestConfirm({
                        title: `Restore backup ${bkp.id}?`,
                        message: `This will restore the catalogue to ${bkp.bookCount} records and ${bkp.copyCount} physical copies saved on ${new Date(
                          bkp.createdAt
                        ).toLocaleString()}.`,
                        confirmLabel: 'Restore Snapshot',
                        destructive: false,
                        onConfirm: () => restoreBackupSnapshot(bkp.id),
                      })
                    }
                    className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs font-medium text-[#0F2342] hover:border-[#0D7377] hover:text-[#0D7377] shrink-0"
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    Restore Backup
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
