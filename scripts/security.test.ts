import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { parseAppMode, resolveAppRoute } from '../src/utils/appRouting';
import {
  buildCustomerTrackingUrl,
  computeTrackingExpiry,
  generateTrackingToken,
  hashTrackingToken,
  isSha256Hex,
  isTrackingAccessAllowed,
  isTrackingExpired,
  isValidTrackingDocId,
  isValidTrackingTokenSyntax,
  redactSensitivePath,
} from '../src/utils/trackingSecurity';

const VALID_TOKEN_SAMPLE = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcDE'; // 43 chars

test('invalid, truncated, or unknown routes render neutral page (never staff login)', () => {
  const brokenPaths = [
    '/reparo',
    '/reparo/',
    '/repar',
    '/reparo/abc',
    '/reparo/too-short-token-123',
    `/reparo/${VALID_TOKEN_SAMPLE}/extra`,
    '/reparo/invalid$chars$in$token$0123456789abc',
    '/qualquer-rota',
    '/login',
    '/admin',
  ];

  for (const mode of ['combined', 'customer', 'staff'] as const) {
    for (const path of brokenPaths) {
      const route = resolveAppRoute(path, {
        mode,
        allowLegacyRepairRouteOnStaff: false,
      });
      assert.equal(
        route.view,
        'invalid',
        `Expected mode=${mode} path=${path} to resolve to neutral invalid page, got ${route.view}`
      );
    }
  }

  // Root path must show neutral page in combined and customer modes (never staff login)
  assert.equal(
    resolveAppRoute('/', { mode: 'combined', allowLegacyRepairRouteOnStaff: false }).view,
    'invalid'
  );
  assert.equal(
    resolveAppRoute('/', { mode: 'customer', allowLegacyRepairRouteOnStaff: false }).view,
    'invalid'
  );
  // Dedicated staff-only deployment opens staff panel at root
  assert.equal(
    resolveAppRoute('/', { mode: 'staff', allowLegacyRepairRouteOnStaff: false }).view,
    'staff'
  );
});

test('valid repair link works in combined & customer modes, blocked in staff mode unless legacy flag enabled', () => {
  const path = `/reparo/${VALID_TOKEN_SAMPLE}`;

  assert.deepEqual(resolveAppRoute(path, { mode: 'combined', allowLegacyRepairRouteOnStaff: false }), {
    view: 'tracking',
    token: VALID_TOKEN_SAMPLE,
  });

  assert.deepEqual(resolveAppRoute(path, { mode: 'customer', allowLegacyRepairRouteOnStaff: false }), {
    view: 'tracking',
    token: VALID_TOKEN_SAMPLE,
  });

  assert.equal(
    resolveAppRoute(path, { mode: 'staff', allowLegacyRepairRouteOnStaff: false }).view,
    'invalid'
  );

  assert.deepEqual(resolveAppRoute(path, { mode: 'staff', allowLegacyRepairRouteOnStaff: true }), {
    view: 'tracking',
    token: VALID_TOKEN_SAMPLE,
  });
});

test('staff panel route (/painel) is strictly isolated by deploy mode', () => {
  assert.equal(
    resolveAppRoute('/painel', { mode: 'combined', allowLegacyRepairRouteOnStaff: false }).view,
    'staff'
  );
  assert.equal(
    resolveAppRoute('/painel/', { mode: 'staff', allowLegacyRepairRouteOnStaff: false }).view,
    'staff'
  );
  assert.equal(
    resolveAppRoute('/painel/estoque', { mode: 'staff', allowLegacyRepairRouteOnStaff: false }).view,
    'staff'
  );
  assert.equal(
    resolveAppRoute('/painel', { mode: 'customer', allowLegacyRepairRouteOnStaff: false }).view,
    'invalid'
  );
  assert.equal(parseAppMode('CUSTOMER'), 'customer');
  assert.equal(parseAppMode('staff'), 'staff');
  assert.equal(parseAppMode('unknown'), 'combined');
});

test('32-byte token generation produces unique base64url tokens stored only as SHA-256 hex hashes', async () => {
  const tokenA = generateTrackingToken();
  const tokenB = generateTrackingToken();

  assert.equal(tokenA.length, 43);
  assert.equal(tokenB.length, 43);
  assert.notEqual(tokenA, tokenB);
  assert.equal(isValidTrackingTokenSyntax(tokenA), true);
  assert.equal(isValidTrackingTokenSyntax(tokenB), true);

  const hashA = await hashTrackingToken(tokenA);
  const hashB = await hashTrackingToken(tokenB);

  assert.equal(isSha256Hex(hashA), true);
  assert.equal(isSha256Hex(hashB), true);
  assert.equal(hashA.length, 64);
  assert.notEqual(hashA, tokenA);
  assert.notEqual(hashA, hashB, 'Distinct customer OS tokens must never collide');
  assert.equal(isValidTrackingDocId(hashA), true);
  assert.equal(isValidTrackingDocId('short'), false);
});

test('expired and revoked links are denied while active links are allowed', () => {
  const now = Date.parse('2026-06-01T12:00:00Z');
  const future = new Date(now + 60_000);
  const past = new Date(now - 60_000);

  assert.equal(isTrackingExpired({ expiresAt: past }, now), true);
  assert.equal(isTrackingAccessAllowed({ expiresAt: past, revoked: false }, now), false);

  assert.equal(isTrackingAccessAllowed({ expiresAt: future, revoked: true }, now), false);
  assert.equal(isTrackingAccessAllowed({ revoked: true }, now), false);

  assert.equal(isTrackingAccessAllowed({ expiresAt: future, revoked: false }, now), true);
  assert.equal(isTrackingAccessAllowed(null, now), false);
  assert.equal(isTrackingAccessAllowed(undefined, now), false);

  const activeExpiry = computeTrackingExpiry('em_reparo', new Date(now)).getTime();
  const deliveredExpiry = computeTrackingExpiry('entregue', new Date(now)).getTime();
  assert.ok(activeExpiry > deliveredExpiry);
  assert.equal(Math.round((activeExpiry - now) / (24 * 60 * 60 * 1000)), 180);
  assert.equal(Math.round((deliveredExpiry - now) / (24 * 60 * 60 * 1000)), 90);
});

test('log redaction strips tracking tokens, hashes, and query parameters', () => {
  assert.equal(
    redactSensitivePath(`repairTracking/${VALID_TOKEN_SAMPLE}`),
    'repairTracking/[redacted]'
  );
  assert.equal(
    redactSensitivePath(`repairTracking/${VALID_TOKEN_SAMPLE}/photos/photo_1`),
    'repairTracking/[redacted]/photos/photo_1'
  );
  assert.equal(
    redactSensitivePath(`/reparo/${VALID_TOKEN_SAMPLE}?ref=whatsapp`),
    '/reparo/[redacted]'
  );
  assert.equal(redactSensitivePath('repairs/abc123'), 'repairs/abc123');
});

test('buildCustomerTrackingUrl respects custom customer origin without double slashes', () => {
  assert.equal(
    buildCustomerTrackingUrl(VALID_TOKEN_SAMPLE, 'https://cliente.luccacell.vercel.app/'),
    `https://cliente.luccacell.vercel.app/reparo/${VALID_TOKEN_SAMPLE}`
  );
});

test('firestore.rules enforces least privilege, no unauthenticated internal reads, no repairTracking listing, and v2 hashes', () => {
  const rulesPath = resolve(process.cwd(), 'firestore.rules');
  const rules = readFileSync(rulesPath, 'utf8');

  // Default deny safety net
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

  // Zero blanket isSignedIn() reads on internal collections
  assert.doesNotMatch(rules, /allow\s+(read|get|list):\s*if\s+isSignedIn\(\)\s*;/);

  // Internal collections require isActiveStaff() / isAdmin() / owner checks
  for (const col of ['devices', 'repairs']) {
    const regex = new RegExp(`match \\/${col}\\/\\{[^}]+\\}\\s*\\{[\\s\\S]*?allow get:[^;]*isActiveStaff\\(\\)[\\s\\S]*?allow list:[^;]*isActiveStaff\\(\\)`);
    assert.match(rules, regex, `Collection ${col} must require isActiveStaff() for get & list`);
  }
  assert.match(rules, /match \/auditLogs\/\{logId\}\s*\{\s*allow get: if isValidId\(logId\) && isAdmin\(\);\s*allow list: if isAdmin\(\);/);
  assert.match(rules, /match \/settings\/\{settingId\}\s*\{\s*allow get: if isValidId\(settingId\) && settingId == 'store' && isActiveStaff\(\);\s*allow list: if false;/);

  // Public repairTracking forbids enumeration and enforces revoked + expiresAt checks
  assert.match(rules, /match \/repairTracking\/\{trackingToken\}\s*\{[\s\S]*?allow list: if false;/);
  assert.match(rules, /isTrackingDocReadable\(docData\)/);
  assert.match(rules, /docData\.revoked != true/);
  assert.match(rules, /docData\.expiresAt > request\.time/);
  assert.match(rules, /resource != null && isTrackingDocReadable\(resource\.data\)/);

  // Master Gate on public photos subcollection
  assert.match(rules, /match \/photos\/\{photoId\}\s*\{\s*allow get: if isValidTrackingToken\(trackingToken\)[\s\S]*?canReadPublicTracking\(trackingToken\)/);
  assert.match(rules, /allow list: if isValidTrackingToken\(trackingToken\)[\s\S]*?canReadPublicTracking\(trackingToken\)/);

  // New repairs must use v2 SHA-256 hash and forbid plaintext trackingToken
  assert.match(rules, /&& 'trackingTokenHash' in incoming\(\)\s*&& !\('trackingToken' in incoming\(\)\)\s*&& incoming\(\)\.trackingVersion == 2/);
  assert.match(rules, /isValidTrackingHash\(hash\)/);

  // Staff deletion is strictly admin-only, cannot delete self, and protects bootstrapped admin
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*?allow delete: if isValidId\(userId\)\s*&& isAdmin\(\)\s*&& request\.auth\.uid != userId/);
  assert.match(rules, /match \/staffDirectory\/\{userId\}[\s\S]*?allow delete: if isValidId\(userId\)\s*&& isAdmin\(\)\s*&& request\.auth\.uid != userId/);
  assert.match(rules, /'DELETE_USER'/);
});
