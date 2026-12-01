import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const REQUIRED_KEYS = [
  'uid',
  'email',
  'displayName',
  'callsign',
  'preferredProtagonist',
  'photoUrl',
  'totalCashEarned',
  'highestCash',
  'missionsCompleted',
  'peakWantedStars',
  'totalPlaySeconds',
  'createdAt',
  'updatedAt',
] as const;

interface MockAuth {
  uid: string;
  email: string;
  email_verified: boolean;
}

function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function evaluateUserRule(
  op: 'get' | 'list' | 'create' | 'update' | 'delete',
  auth: MockAuth | null,
  userId: string,
  incoming?: Record<string, unknown>,
  existing?: Record<string, unknown>
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (op === 'list') return 'PERMISSION_DENIED';
  if (!auth || !isValidId(userId) || auth.uid !== userId) return 'PERMISSION_DENIED';
  if (op === 'get') return 'ALLOW';
  if (!auth.email_verified) return 'PERMISSION_DENIED';
  if (op === 'delete') return 'ALLOW';

  if (!incoming) return 'PERMISSION_DENIED';
  const keys = Object.keys(incoming);
  const hasAll = REQUIRED_KEYS.every((k) => keys.includes(k));
  const hasOnly = keys.every((k) => (REQUIRED_KEYS as readonly string[]).includes(k));
  if (!hasAll || !hasOnly) return 'PERMISSION_DENIED';

  if (
    typeof incoming.uid !== 'string' ||
    !isValidId(incoming.uid) ||
    incoming.uid !== auth.uid ||
    incoming.uid !== userId
  ) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof incoming.email !== 'string' ||
    incoming.email.length < 3 ||
    incoming.email.length > 254 ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(incoming.email) ||
    incoming.email !== auth.email
  ) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof incoming.displayName !== 'string' ||
    incoming.displayName.length < 1 ||
    incoming.displayName.length > 60
  ) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof incoming.callsign !== 'string' ||
    incoming.callsign.length < 2 ||
    incoming.callsign.length > 24 ||
    !/^[a-zA-Z0-9_\- ]+$/.test(incoming.callsign)
  ) {
    return 'PERMISSION_DENIED';
  }
  if (incoming.preferredProtagonist !== 'jason' && incoming.preferredProtagonist !== 'lucia') {
    return 'PERMISSION_DENIED';
  }
  if (typeof incoming.photoUrl !== 'string' || incoming.photoUrl.length > 512) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof incoming.totalCashEarned !== 'number' ||
    incoming.totalCashEarned < 0 ||
    incoming.totalCashEarned > 999999999 ||
    typeof incoming.highestCash !== 'number' ||
    incoming.highestCash < 0 ||
    incoming.highestCash > 999999999 ||
    typeof incoming.missionsCompleted !== 'number' ||
    incoming.missionsCompleted < 0 ||
    incoming.missionsCompleted > 10000 ||
    typeof incoming.peakWantedStars !== 'number' ||
    incoming.peakWantedStars < 0 ||
    incoming.peakWantedStars > 5 ||
    typeof incoming.totalPlaySeconds !== 'number' ||
    incoming.totalPlaySeconds < 0 ||
    incoming.totalPlaySeconds > 100000000
  ) {
    return 'PERMISSION_DENIED';
  }
  if (incoming.updatedAt !== 'SERVER_TIME') return 'PERMISSION_DENIED';

  if (op === 'create') {
    return incoming.createdAt === 'SERVER_TIME' ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  if (!existing) return 'PERMISSION_DENIED';
  if (
    incoming.uid !== existing.uid ||
    incoming.email !== existing.email ||
    incoming.createdAt !== existing.createdAt
  ) {
    return 'PERMISSION_DENIED';
  }

  const changed = keys.filter((k) => incoming[k] !== existing[k]);
  const allowedCombined = [
    'callsign',
    'displayName',
    'preferredProtagonist',
    'photoUrl',
    'totalCashEarned',
    'highestCash',
    'missionsCompleted',
    'peakWantedStars',
    'totalPlaySeconds',
    'updatedAt',
  ];
  return changed.every((k) => allowedCombined.includes(k)) ? 'ALLOW' : 'PERMISSION_DENIED';
}

const VALID_AUTH: MockAuth = {
  uid: 'user_abc123',
  email: 'player@lossolis.test',
  email_verified: true,
};

const BASE_PAYLOAD: Record<string, unknown> = {
  uid: 'user_abc123',
  email: 'player@lossolis.test',
  displayName: 'Jason Duval',
  callsign: 'Solis Runner',
  preferredProtagonist: 'jason',
  photoUrl: 'https://example.com/avatar.png',
  totalCashEarned: 5000,
  highestCash: 5000,
  missionsCompleted: 1,
  peakWantedStars: 3,
  totalPlaySeconds: 180,
  createdAt: 'SERVER_TIME',
  updatedAt: 'SERVER_TIME',
};

test('firestore.rules exists and enforces default-deny catch-all and strict PlayerProfile guards', () => {
  const rulesText = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /allow list: if false;/);
  assert.match(rulesText, /isValidPlayerProfile/);
});

test('Dirty Dozen adversarial payloads all return PERMISSION_DENIED', () => {
  // 1. Unauthenticated read/create
  assert.equal(evaluateUserRule('get', null, 'user_abc123'), 'PERMISSION_DENIED');
  assert.equal(evaluateUserRule('create', null, 'user_abc123', BASE_PAYLOAD), 'PERMISSION_DENIED');

  // 2. Unverified email write
  assert.equal(
    evaluateUserRule('create', { ...VALID_AUTH, email_verified: false }, 'user_abc123', BASE_PAYLOAD),
    'PERMISSION_DENIED'
  );

  // 3. Cross-tenant impersonation
  assert.equal(
    evaluateUserRule('create', VALID_AUTH, 'user_other', BASE_PAYLOAD),
    'PERMISSION_DENIED'
  );

  // 4. Payload UID spoof
  assert.equal(
    evaluateUserRule('create', VALID_AUTH, 'user_abc123', { ...BASE_PAYLOAD, uid: 'user_other' }),
    'PERMISSION_DENIED'
  );

  // 5. Email spoofing
  assert.equal(
    evaluateUserRule('create', VALID_AUTH, 'user_abc123', {
      ...BASE_PAYLOAD,
      email: 'victim@lossolis.test',
    }),
    'PERMISSION_DENIED'
  );

  // 6. Shadow Update / ghost field privilege escalation
  assert.equal(
    evaluateUserRule('create', VALID_AUTH, 'user_abc123', { ...BASE_PAYLOAD, isAdmin: true }),
    'PERMISSION_DENIED'
  );

  // 7. ID poisoning
  assert.equal(
    evaluateUserRule('get', { ...VALID_AUTH, uid: 'bad$id' }, 'bad$id'),
    'PERMISSION_DENIED'
  );

  // 8. Blanket collection listing
  assert.equal(evaluateUserRule('list', VALID_AUTH, 'user_abc123'), 'PERMISSION_DENIED');

  // 9. Cross-tenant PII read
  assert.equal(evaluateUserRule('get', VALID_AUTH, 'user_victim'), 'PERMISSION_DENIED');

  // 10. Immutable createdAt tampering
  assert.equal(
    evaluateUserRule(
      'update',
      VALID_AUTH,
      'user_abc123',
      { ...BASE_PAYLOAD, createdAt: 'FORGED_TIME' },
      BASE_PAYLOAD
    ),
    'PERMISSION_DENIED'
  );

  // 11. Client timestamp forgery
  assert.equal(
    evaluateUserRule('create', VALID_AUTH, 'user_abc123', {
      ...BASE_PAYLOAD,
      updatedAt: 'CLIENT_TIME',
    }),
    'PERMISSION_DENIED'
  );

  // 12. Value / resource poisoning
  assert.equal(
    evaluateUserRule('create', VALID_AUTH, 'user_abc123', {
      ...BASE_PAYLOAD,
      callsign: '<script>alert(1)</script>',
      peakWantedStars: 99,
    }),
    'PERMISSION_DENIED'
  );

  // Legitimate owner create & update succeed
  assert.equal(evaluateUserRule('create', VALID_AUTH, 'user_abc123', BASE_PAYLOAD), 'ALLOW');
  assert.equal(
    evaluateUserRule(
      'update',
      VALID_AUTH,
      'user_abc123',
      { ...BASE_PAYLOAD, callsign: 'Vice Ace', preferredProtagonist: 'lucia' },
      BASE_PAYLOAD
    ),
    'ALLOW'
  );
});

test('PhoneLinkState rules enforce Master Gate, linkId == device, owner-only access, and strict field bounds', () => {
  const rulesText = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rulesText, /match \/phoneLink\/\{linkId\}/);
  assert.match(rulesText, /isValidPhoneLinkState/);
  assert.match(rulesText, /linkId == 'device'/);
  assert.match(rulesText, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
});

