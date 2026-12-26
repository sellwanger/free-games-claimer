// Version order used by the panel's update check.
// Run with: node test/version.js
import assert from 'node:assert/strict';
import { isNewerVersion, updateStatus } from '../src/version.js';

// Oldest to newest.
const order = [
  '2.9.9', '2.13.11', '2.13.12',
  '2.13.12-fork.1', '2.13.12-fork.2', '2.13.12-fork.3', '2.13.12-fork.10',
  '2.13.12-r4', '2.13.12-r9', '2.13.12-r10', '2.13.12-r100',
  '2.13.13', '2.13.13-r1', '2.14.0-r1',
];

for (let i = 0; i < order.length; i++) {
  for (let j = 0; j < order.length; j++) {
    assert.equal(isNewerVersion(`v${order[i]}`, order[j]), i > j, `v${order[i]} newer than ${order[j]}`);
  }
}
assert.equal(isNewerVersion('', '2.13.12'), false);
assert.equal(isNewerVersion('v2.13.12', ''), false);

console.log(`✓ [PASS] ${order.length} versions in order`);

const version = '2.13.12-r4';
const same = { latest: 'v2.13.12-r4', behind: false };
const newer = { latest: 'v2.13.12-r5', behind: true };
const cases = [
  ['disabled', { disabled: true, check: newer, attempt: 'ok' }],
  ['pending', { check: null, attempt: null }],
  ['pending', { check: same, attempt: null }],
  // stored before the image was updated to r4
  ['pending', { check: { latest: 'v2.13.12-r4', behind: true }, attempt: null }],
  ['behind', { check: newer, attempt: null }],
  ['behind', { check: newer, attempt: 'failed' }],
  ['behind', { check: newer, attempt: 'ok' }],
  ['failed', { check: null, attempt: 'failed' }],
  ['failed', { check: same, attempt: 'failed' }],
  ['current', { check: same, attempt: 'ok' }],
  // image built from main before its release exists
  ['current', { check: { latest: 'v2.13.12-r3' }, attempt: 'ok' }],
];
for (const [expected, input] of cases) assert.equal(updateStatus({ version, ...input }), expected, JSON.stringify(input));
console.log(`✓ [PASS] ${cases.length} update states`);
