// Retry around Steam's search request.
// Run with: node test/steam-search.js
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchWithRetry } from '../src/steam-search.js';

let passed = 0;
const t = async (name, fn) => {
  await fn();
  passed++;
  console.log('ok -', name);
};

// Plays the given steps in order: an Error is thrown, a number is a status.
const run = async steps => {
  const waits = [];
  let calls = 0;
  const request = async () => {
    const s = steps[calls++];
    if (s instanceof Error) throw s;
    return { status: s, text: `body ${s}` };
  };
  const out = await fetchWithRetry(request, { sleep: async ms => waits.push(ms) }).catch(e => e);
  return { out, waits, calls };
};
const hangUp = () => new Error('apiRequestContext.get: socket hang up\nCall log: ...');

await t('success on the first attempt does not wait', async () => {
  const r = await run([200]);
  assert.equal(r.out.status, 200);
  assert.deepEqual(r.waits, []);
});
await t('recovers after a dropped connection', async () => {
  const r = await run([hangUp(), 200]);
  assert.equal(r.out.status, 200);
  assert.deepEqual(r.waits, [5000]);
});
await t('retries 429 and 5xx, returns the last answer', async () => {
  const r = await run([429, 503, 502]);
  assert.equal(r.out.status, 502);
  assert.deepEqual(r.waits, [5000, 15000]);
});
await t('other client errors are final', async () => {
  const r = await run([403, 200]);
  assert.equal(r.out.status, 403);
  assert.equal(r.calls, 1);
});
await t('throws the original error after three attempts', async () => {
  const r = await run([hangUp(), hangUp(), hangUp(), 200]);
  assert.match(r.out.message, /socket hang up/);
  assert.equal(r.calls, 3);
});
await t('a real socket hang up is recovered', async () => {
  let hits = 0;
  const server = http.createServer((req, res) => {
    if (++hits === 1) req.socket.destroy();
    else res.end('ok');
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const reasons = [];
  const request = () => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: server.address().port, agent: false }, res => {
      let text = '';
      res.on('data', d => text += d).on('end', () => resolve({ status: res.statusCode, text }));
    }).on('error', reject);
  });
  const res = await fetchWithRetry(request, { backoffMs: [1], sleep: async () => {}, onRetry: r => reasons.push(r) });
  server.close();
  assert.equal(res.text, 'ok');
  assert.deepEqual(reasons, ['socket hang up']);
});

console.log(`${passed} passed`);
