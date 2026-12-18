import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static verification runner for St. Dominic's Digital Library Firestore Security Rules.
 * Verifies that all 12 Dirty Dozen security invariants from security_spec.md and every
 * collection declared in firebase-blueprint.json are enforced in firestore.rules.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

const rules = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

// 1. Default-deny safety net
assert.ok(
  rules.includes('match /{document=**}') && rules.includes('allow read, write: if false;'),
  'Must include global default-deny catch-all'
);

// 2. Every collection in firebase-blueprint.json must have a match block in firestore.rules
const collections = Object.keys(blueprint.firestore || {});
assert.ok(collections.length >= 12, 'Blueprint must define all library collections');
for (const colPath of collections) {
  const segment = colPath.split('/')[1];
  assert.ok(
    rules.includes(`match /${segment}/`),
    `Collection ${colPath} must be explicitly protected in firestore.rules`
  );
}

// 3. Verify all Dirty Dozen guards exist verbatim
assert.ok(rules.includes('request.auth.token.email_verified == true'), 'Email spoofing guard required');
assert.ok(rules.includes("incoming().role == 'viewer'"), 'Self-admin privilege escalation guard required');
assert.ok(rules.includes("affectedKeys().hasOnly(['displayName', 'updatedAt'])"), 'Self-role tampering guard required');
assert.ok(rules.includes('match /private/{docId}'), 'Split PII isolation subcollection required');
assert.ok(rules.includes('data.keys().hasOnly('), 'Shadow/ghost field rejection required');
assert.ok(rules.includes('incoming().accessionNumber == existing().accessionNumber'), 'Immutable accession number guard required');
assert.ok(rules.includes('!exists(/databases/$(database)/documents/accessionRetired/$(accDocId))'), 'Retired number reuse guard required');
assert.ok(rules.includes('incoming().version == existing().version + 1'), 'Optimistic concurrency version guard required');
assert.ok(rules.includes('tokens.size() <= 40'), 'Bounded array / DoW guard required');
assert.ok(rules.includes('data.updatedAt == request.time'), 'Server timestamp integrity guard required');
assert.ok(rules.includes('allow update, delete: if false;'), 'Immutable audit trail guard required');
assert.ok(rules.includes('existsAfter(/databases/$(database)/documents/accessionRetired/$(accDocId))'), 'Atomic deletion retirement guard required');

console.log('ALL 12 FIRESTORE SECURITY RULES INVARIANTS VERIFIED.');
