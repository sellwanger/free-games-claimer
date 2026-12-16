// Matrix target URL building + NOTIFY merge (fork addition).
// Run with: node test/notify-targets.js
import assert from 'node:assert/strict';
import { matrixAppriseUrl, notifyTargets, notifyTargetsString } from '../src/notify-targets.js';

let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('ok -', name); };

t('incomplete Matrix config gives no URL', () => {
  assert.equal(matrixAppriseUrl({}), '');
  assert.equal(matrixAppriseUrl({ matrixHomeserver: 'matrix.org', matrixRoom: '#a:matrix.org' }), '');
  assert.equal(matrixAppriseUrl({ matrixHomeserver: 'matrix.org', matrixUser: 'bot', matrixPassword: 'x' }), '');
  assert.equal(matrixAppriseUrl({ matrixHomeserver: 'matrix.org', matrixRoom: '#a:matrix.org', matrixUser: 'bot' }), '');
});

t('token login, https default, room alias encoded', () => {
  assert.equal(
    matrixAppriseUrl({ matrixHomeserver: 'matrix.example.org', matrixRoom: '#games:example.org', matrixToken: 'syt_abc' }),
    'matrixs://syt_abc@matrix.example.org/%23games%3Aexample.org');
});

t('token wins over user + password', () => {
  const u = matrixAppriseUrl({ matrixHomeserver: 'm.example', matrixRoom: '!r:m.example', matrixToken: 'tok', matrixUser: 'bot', matrixPassword: 'pw' });
  assert.equal(u, 'matrixs://tok@m.example/!r%3Am.example');
});

t('user + password, scheme/path stripped, port kept, @user:server reduced, special chars encoded', () => {
  const u = matrixAppriseUrl({ matrixHomeserver: 'https://matrix.example.org:8448/', matrixRoom: '#a:example.org, !b:example.org', matrixUser: '@bot:example.org', matrixPassword: 'p@ss w,rd' });
  assert.equal(u, 'matrixs://bot:p%40ss%20w%2Crd@matrix.example.org:8448/%23a%3Aexample.org/!b%3Aexample.org');
  assert.ok(!u.includes(','), 'no raw comma: NOTIFY is split on commas');
});

t('http:// homeserver uses matrix://', () => {
  assert.equal(matrixAppriseUrl({ matrixHomeserver: 'http://localhost:8008', matrixRoom: '!r:localhost', matrixToken: 't' }), 'matrix://t@localhost:8008/!r%3Alocalhost');
});

t('notifyTargets merges NOTIFY lines/commas with Matrix', () => {
  const n = { notify: 'pover://a@b\n tgram://x/y , ', matrixHomeserver: 'm.example', matrixRoom: '!r:m.example', matrixToken: 't' };
  assert.deepEqual(notifyTargets(n), ['pover://a@b', 'tgram://x/y', 'matrixs://t@m.example/!r%3Am.example']);
  assert.equal(notifyTargetsString({}), '');
  assert.equal(notifyTargetsString({ notify: 'pover://a@b' }), 'pover://a@b');
});

console.log(`${passed} passed`);
