import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Database,
  Download,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import {
  downloadLocalLibraryBackupJson,
  migrateLocalLibraryToCloud,
  verifyCloudMigration,
} from '../services/cloudMigrationService';
import {
  MigrationProgress,
  MigrationVerificationReport,
  StaffRole,
} from '../types/library';

export const CloudSyncAdminPanel: React.FC = () => {
  const {
    user,
    role,
    isAdmin,
    isStaff,
    signInWithGoogle,
    staffDirectory,
    refreshStaffDirectory,
    updateStaffRole,
  } = useAuth();
  const { state, cloudCounters, notify, refreshCloudState } = useLibrary();

  const [backupFileName, setBackupFileName] = useState<string | null>(null);
  const [migrating, setMigrating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [progress, setProgress] = useState<MigrationProgress | null>(null);
  const [report, setReport] = useState<MigrationVerificationReport | null>(null);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  const handleDownloadBackup = () => {
    const file = downloadLocalLibraryBackupJson(state);
    setBackupFileName(file);
    notify('success', `Downloaded complete local backup (${file}).`);
  };

  const handleRunMigration = async () => {
    if (!user || !isStaff) {
      notify('error', 'Sign in with an authorized Librarian or Admin account first.');
      return;
    }
    setMigrating(true);
    setProgress({ stage: 'Creating automatic local JSON backup...', completed: 0, total: 1 });
    try {
      // Step 1: Always download safety backup before migrating if not already downloaded
      if (!backupFileName) {
        const file = downloadLocalLibraryBackupJson(state);
        setBackupFileName(file);
      }

      // Step 2: Safe batched idempotent migration (never wipes localStorage)
      const verification = await migrateLocalLibraryToCloud(
        state,
        {
          uid: user.uid,
          displayName: user.displayName || user.email || 'Library Admin',
        },
        (p) => setProgress(p)
      );
      setReport(verification);
      await refreshCloudState();
      notify(
        verification.allCountsMatched ? 'success' : 'info',
        verification.allCountsMatched
          ? `Verified migration complete: ${verification.cloudCounts.books} books and ${verification.cloudCounts.accessionRecords} accession records stored in shared cloud database.`
          : 'Migration completed with count differences — inspect the verification summary below.'
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Migration failed.';
      notify('error', `Migration paused safely (local data untouched): ${msg}`);
    } finally {
      setMigrating(false);
    }
  };

  const handleVerifyOnly = async () => {
    if (!user || !isStaff) return;
    setVerifying(true);
    try {
      const verification = await verifyCloudMigration(state);
      setReport(verification);
      notify(
        'info',
        `Cloud database currently holds ${verification.cloudCounts.books} catalogue titles and ${verification.cloudCounts.accessionRecords} accession records.`
      );
    } catch (error) {
      notify(
        'error',
        error instanceof Error ? error.message : 'Could not verify cloud counts.'
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleRoleChange = async (uid: string, nextRole: StaffRole, active: boolean) => {
    setUpdatingUid(uid);
    try {
      const res = await updateStaffRole(uid, nextRole, active);
      if (res.ok) {
        notify('success', 'Updated staff permissions in shared database.');
      } else {
        notify('error', res.error || 'Could not update role.');
      }
    } finally {
      setUpdatingUid(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Shared Database & Safe Migration Card */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-5">
        <div className="flex flex-col gap-3 border-b border-[#EFECE4] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EEF6F6] text-[#0D7377]">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-[#0F2342]">
                Shared Multi-User Cloud Database &amp; Safe Data Migration
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                All authorized librarians share one live Firestore database with atomic accession
                number locks, optimistic edit conflict detection, and server-side pagination for
                5,000+ records. Local browser data is never wiped.
              </p>
            </div>
          </div>

          {!user ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="rounded-lg bg-[#0D7377] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A5C60] whitespace-nowrap shrink-0"
            >
              Sign In with Google
            </button>
          ) : (
            <div className="text-right text-xs">
              <p className="font-semibold text-[#0F2342]">
                {user.displayName || user.email}
              </p>
              <p className="text-slate-500">
                Role: <span className="font-semibold uppercase text-[#0D7377]">{role}</span>
              </p>
            </div>
          )}
        </div>

        {/* Live Cloud vs Local Summary */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3">
            <p className="text-[11px] font-medium text-slate-500">Cloud Catalogue Titles</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#0F2342] tabular-nums">
              {cloudCounters ? cloudCounters.totalBooks.toLocaleString() : '—'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Local backup: {state.books.length}
            </p>
          </div>
          <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3">
            <p className="text-[11px] font-medium text-slate-500">Cloud Accession Numbers</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#0F2342] tabular-nums">
              {cloudCounters ? cloudCounters.totalAccessions.toLocaleString() : '—'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Local backup: {(state.accessionRecords || []).length}
            </p>
          </div>
          <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3">
            <p className="text-[11px] font-medium text-slate-500">Next Atomic Accession #</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#0D7377] tabular-nums">
              #{(cloudCounters?.accessionSequenceLast ?? state.accessionSequenceLast ?? 0) + 1}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">Transaction-protected</p>
          </div>
          <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3">
            <p className="text-[11px] font-medium text-slate-500">Last Cloud Migration</p>
            <p className="mt-1 text-xs font-semibold text-[#0F2342]">
              {cloudCounters?.migrationCompletedAt
                ? new Date(cloudCounters.migrationCompletedAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                : 'Not yet migrated'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {cloudCounters?.migrationCompletedAt ? 'Verified in Firestore' : 'Ready to migrate'}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3.5 py-2 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#0D7377]" />
            1. Download Local Backup (.json)
          </button>

          <button
            type="button"
            disabled={!isStaff || migrating}
            onClick={() => void handleRunMigration()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2342] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19355F] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Database className="h-3.5 w-3.5" />
            {migrating ? 'Migrating in Safe Batches...' : '2. Backup & Migrate Existing Data to Cloud'}
          </button>

          <button
            type="button"
            disabled={!isStaff || verifying}
            onClick={() => void handleVerifyOnly()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3.5 py-2 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#0D7377] ${verifying ? 'animate-spin' : ''}`} />
            3. Verify Cloud Counts
          </button>
        </div>

        {backupFileName && (
          <p className="mt-2 text-xs text-[#15803D]">
            Safety backup saved to your computer: <span className="font-mono">{backupFileName}</span>
          </p>
        )}

        {progress && migrating && (
          <div className="mt-4 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-[#0F2342]">
              <span>{progress.stage}</span>
              <span className="font-mono tabular-nums">
                {progress.completed} / {progress.total}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E6E1D6]">
              <div
                className="h-full bg-[#0D7377] transition-all duration-200"
                style={{
                  width: `${Math.min(100, Math.round((progress.completed / Math.max(1, progress.total)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Verified Migration Comparison Table */}
        {report && (
          <div className="mt-4 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#166534]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Cloud Verification Summary ({new Date(report.verifiedAt).toLocaleTimeString('en-IN')})
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div>
                <span className="text-slate-600">Catalogue Books:</span>{' '}
                <strong className="font-mono text-[#0F2342]">
                  {report.cloudCounts.books} / {report.localCounts.books}
                </strong>
              </div>
              <div>
                <span className="text-slate-600">Accession Records:</span>{' '}
                <strong className="font-mono text-[#0F2342]">
                  {report.cloudCounts.accessionRecords} / {report.localCounts.accessionRecords}
                </strong>
              </div>
              <div>
                <span className="text-slate-600">Physical Copies:</span>{' '}
                <strong className="font-mono text-[#0F2342]">
                  {report.cloudCounts.copies} / {report.localCounts.copies}
                </strong>
              </div>
              <div>
                <span className="text-slate-600">Students / Loans:</span>{' '}
                <strong className="font-mono text-[#0F2342]">
                  {report.cloudCounts.students} / {report.cloudCounts.transactions}
                </strong>
              </div>
            </div>
            {(report.sampleEnglishTitle || report.sampleKannadaTitle) && (
              <div className="mt-2.5 border-t border-[#BBF7D0] pt-2 text-[11px] text-[#166534]">
                {report.sampleEnglishTitle && (
                  <p>Verified English sample in cloud: &quot;{report.sampleEnglishTitle}&quot;</p>
                )}
                {report.sampleKannadaTitle && (
                  <p>Verified Kannada sample in cloud: &quot;{report.sampleKannadaTitle}&quot;</p>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Multi-User Role-Based Access Control (RBAC) */}
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-5">
        <div className="flex flex-col gap-3 border-b border-[#EFECE4] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FAF8F4] text-[#0F2342]">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-[#0F2342]">
                Authorized Librarians &amp; Role Permissions
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Ask additional librarians to open St. Dominic&apos;s Digital Library on their
                computer and click &quot;Sign in with Google&quot;. Their account will appear below
                as Read-Only Viewer until an Admin promotes them to Librarian or Admin.
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => void refreshStaffDirectory()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6C8] bg-white px-3 py-1.5 text-xs font-medium text-[#0F2342] hover:bg-[#FAF8F4] whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5 text-[#0D7377]" />
              Refresh Staff List
            </button>
          )}
        </div>

        {!isAdmin ? (
          <p className="mt-4 text-xs text-slate-600">
            Sign in with the school Administrator account to manage librarian roles and permissions.
            Unauthorized users cannot edit or delete records.
          </p>
        ) : staffDirectory.length === 0 ? (
          <p className="mt-4 text-xs text-slate-600">
            No additional staff profiles found yet. When another librarian signs in with Google,
            click &quot;Refresh Staff List&quot; to grant them Librarian access.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6E1D6] bg-[#FAF8F4] text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-3 py-2">Staff Member</th>
                  <th className="px-3 py-2">Email (Admin-Only)</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {staffDirectory.map((member) => {
                  const isSelf = member.uid === user?.uid;
                  return (
                    <tr key={member.uid}>
                      <td className="px-3 py-2.5 font-medium text-[#0F2342]">
                        {member.displayName} {isSelf ? '(You)' : ''}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                        {member.email || 'Private'}
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          disabled={isSelf || updatingUid === member.uid}
                          value={member.role}
                          onChange={(e) =>
                            void handleRoleChange(
                              member.uid,
                              e.target.value as StaffRole,
                              member.active
                            )
                          }
                          aria-label={`Role for ${member.displayName}`}
                          className="rounded-md border border-[#DCD6C8] bg-white px-2.5 py-1 text-xs font-medium text-[#0F2342] disabled:bg-[#FAF8F4] disabled:text-slate-500"
                        >
                          <option value="viewer">Viewer (Read-Only)</option>
                          <option value="librarian">Librarian (Add / Edit / Issue)</option>
                          <option value="admin">Admin (Full Control)</option>
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          disabled={isSelf || updatingUid === member.uid}
                          onClick={() =>
                            void handleRoleChange(member.uid, member.role, !member.active)
                          }
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap disabled:opacity-45 ${
                            member.active
                              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                              : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                          }`}
                        >
                          {member.active ? 'Active' : 'Suspended'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
