# St. Dominic's Digital Library — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Unique & Permanent Accession Numbers**: Each document in `/accessionRecords/{accDocId}` has document ID equal to `string(accessionNumber)` (positive integer). Creation is denied if `/accessionRetired/{accDocId}` exists, and updates can never change `accessionNumber`, `id`, `createdByUid`, or `createdAt`.
2. **Atomic Retirement on Deletion**: Deleting an accession record requires staff/admin authority AND `existsAfter(/databases/$(database)/documents/accessionRetired/$(accDocId))` in the same transaction so deleted accession numbers are permanently retired and cannot be reused.
3. **Optimistic Concurrency (`version`)**: Every update to `/books/{bookDocId}` and `/accessionRecords/{accDocId}` must strictly increment `version == existing().version + 1` and stamp `updatedAt == request.time`, preventing silent overwrites between concurrent librarians.
4. **Role-Based Access Control (RBAC)**:
   - `admin`: Bootstrapped runtime admin (`shrirakshashenoy1927@gmail.com` with `email_verified == true`) or active `staffUsers/{uid}` with `role == 'admin'`. Can manage roles, edit/delete books and accession records, run migrations, and manage circulation.
   - `librarian`: Active `staffUsers/{uid}` with `role == 'librarian'`. Can create/edit books, accession records, students, transactions, and exchanges. Cannot change user roles or delete staff profiles.
   - `viewer` / unauthenticated user: Read-only access to public library catalogue (`books`, `accessionRecords`, `copies`, `libraryMeta`, `exchanges` where `visibility == 'library'`). Cannot read student PII (`students`, `transactions`), private emails (`staffUsers/{uid}/private`), or mutate any library records.
5. **PII Isolation**: Staff emails live strictly in `/staffUsers/{userId}/private/{docId}` readable only by the owner (`request.auth.uid == userId`) or `isAdmin()`. Student records (`/students/{studentId}`) are readable and writable only by verified `isStaff()`.
6. **Immutable Audit Trails**: Documents in `/editHistory/{entryId}`, `/activities/{activityId}`, and `/accessionRetired/{accDocId}` are append-only (`allow update, delete: if false;`).
7. **Terminal State Locking**: Once an `/transactions/{txId}` reaches `status == 'Returned'`, only an admin can alter it; standard librarians cannot reopen returned loans.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Privilege Escalation (Self-Admin Signup)**: Non-admin user attempts to create `/staffUsers/{uid}` with `role: 'admin'`.
2. **Role Tampering**: Librarian attempts to update their own `/staffUsers/{uid}` changing `role` from `'librarian'` to `'admin'`.
3. **Email Spoofing**: Unverified token (`email_verified: false`) with admin email attempts to write to `/books/1`.
4. **PII Leak**: Authenticated non-admin viewer attempts `get` on `/staffUsers/{otherUid}/private/info` or `/students/STU-001`.
5. **Shadow / Ghost Field Injection**: Staff user creates `/accessionRecords/1` with an extra undeclared field `isSuperApproved: true`.
6. **Accession Number Mutation**: Librarian attempts to update `/accessionRecords/1` changing `accessionNumber` from `1` to `99`.
7. **Retired Number Reuse**: Librarian attempts to create `/accessionRecords/2` while `/accessionRetired/2` exists.
8. **Silent Concurrent Overwrite (Stale Version)**: Librarian attempts to update `/books/1` with `version: 1` when existing `version` is `2`.
9. **ID Poisoning / DoW**: Attacker attempts to write `/books/a...200chars...` or insert a `title` exceeding 300 chars or `searchTokens` array exceeding 40 items.
10. **Client Timestamp Forgery**: Staff user creates `/accessionRecords/5` with a forged client `createdAt` timestamp instead of `serverTimestamp()` (`request.time`).
11. **Audit Log Erasure**: Librarian attempts to update or delete an entry in `/editHistory/{entryId}` or `/activities/{activityId}`.
12. **Orphaned Delete Without Retirement**: Librarian attempts to delete `/accessionRecords/3` without atomically creating `/accessionRetired/3` in the same transaction.
