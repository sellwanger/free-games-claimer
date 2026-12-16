// Matrix target URL building + NOTIFY merge (fork addition).
// Run with: node test/notify-targets.js
import assert from 'node:assert/strict';
import { matrixAppriseUrl, xmppAppriseUrl, telegramAppriseUrl, notifyTargets, notifyTargetsString } from '../src/notify-targets.js';

let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('ok -', name); };

t('incomplete Matrix config gives no URL', () => {
  assert.equal(matrixAppriseUrl({}), '');
  assert.equal(matrixAppriseUrl({ matrixHomeserver: 'matrix.org', matrixRoom: '#a:matrix.org' }), '');
  assert.equal(matrixAppriseUrl({ matrixHomeserver: 'matrix.org', matrixToken: 't' }), '');
  assert.equal(matrixAppriseUrl({ matrixRoom: '#a:matrix.org', matrixToken: 't' }), '');
});

t('token login, https default, room alias encoded', () => {
  assert.equal(
    matrixAppriseUrl({ matrixHomeserver: 'matrix.example.org', matrixRoom: '#games:example.org', matrixToken: 'syt_abc' }),
    'matrixs://syt_abc@matrix.example.org/%23games%3Aexample.org');
});

t('scheme/path stripped, port kept, several rooms', () => {
  assert.equal(
    matrixAppriseUrl({ matrixHomeserver: 'https://matrix.example.org:8448/', matrixRoom: '#a:example.org, !b:example.org', matrixToken: 'syt_x' }),
    'matrixs://syt_x@matrix.example.org:8448/%23a%3Aexample.org/!b%3Aexample.org');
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

t('XMPP: incomplete config gives no URL', () => {
  assert.equal(xmppAppriseUrl({}), '');
  assert.equal(xmppAppriseUrl({ xmppJid: 'bot@example.org', xmppPassword: 'pw' }), '');
  assert.equal(xmppAppriseUrl({ xmppJid: 'bot@example.org', xmppTo: 'sven@example.org' }), '');
  assert.equal(xmppAppriseUrl({ xmppJid: 'bot', xmppPassword: 'pw', xmppTo: 'sven@example.org' }), '', 'JID needs a domain');
});

t('XMPP: full JID as user, host from JID domain, special chars encoded', () => {
  assert.equal(
    xmppAppriseUrl({ xmppJid: 'fgcbot@example.org', xmppPassword: 'p@ss w,rd', xmppTo: 'sven@example.org' }),
    'xmpps://fgcbot%40example.org:p%40ss%20w%2Crd@example.org/sven%40example.org');
});

t('XMPP: resource dropped, server override with port, group chat with #, xmpp: prefixes', () => {
  assert.equal(
    xmppAppriseUrl({ xmppJid: 'xmpp:fgcbot@example.org/claimer', xmppPassword: 'pw', xmppTo: 'xmpp:sven@example.org, #games@conference.example.org', xmppServer: 'xmpp.example.org:5222' }),
    'xmpps://fgcbot%40example.org:pw@xmpp.example.org:5222/sven%40example.org/%23games%40conference.example.org');
});

t('notifyTargets: Matrix and XMPP together, each optional', () => {
  const mx = { matrixHomeserver: 'm.example', matrixRoom: '!r:m.example', matrixToken: 't' };
  const xm = { xmppJid: 'b@x.example', xmppPassword: 'pw', xmppTo: 's@x.example' };
  assert.deepEqual(notifyTargets({ ...mx, ...xm }), ['matrixs://t@m.example/!r%3Am.example', 'xmpps://b%40x.example:pw@x.example/s%40x.example']);
  assert.deepEqual(notifyTargets(xm), ['xmpps://b%40x.example:pw@x.example/s%40x.example']);
});

t('Telegram: invalid token or no chat gives no URL', () => {
  assert.equal(telegramAppriseUrl({}), '');
  assert.equal(telegramAppriseUrl({ telegramToken: '123:abc' }), '');
  assert.equal(telegramAppriseUrl({ telegramToken: 'not-a-token', telegramChatId: '1' }), '');
});

t('Telegram: user, group topic and @channel; "bot" prefix tolerated', () => {
  assert.equal(
    telegramAppriseUrl({ telegramToken: 'bot123456789:AAH_dq-Tc', telegramChatId: '987654321, -1001234567890:42 @mychannel' }),
    'tgram://123456789:AAH_dq-Tc/987654321/-1001234567890:42/%40mychannel');
});

t('notifyTargets: Matrix, XMPP and Telegram together', () => {
  const n = { matrixHomeserver: 'm.example', matrixRoom: '!r:m.example', matrixToken: 't',
    xmppJid: 'b@x.example', xmppPassword: 'pw', xmppTo: 's@x.example',
    telegramToken: '1:A', telegramChatId: '5' };
  assert.equal(notifyTargets(n).length, 3);
  assert.equal(notifyTargets(n)[2], 'tgram://1:A/5');
});

console.log(`${passed} passed`);
