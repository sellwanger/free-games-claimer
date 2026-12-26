// Run summary collector + message (fork addition).
// Run with: node test/run-summary.js
import assert from 'node:assert/strict';
import { createRunCollector, buildRunSummary } from '../src/run-summary.js';

let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('ok -', name); };

const LOG = `=== Free Games Run v2.13.4 — 2026-12-16 ===
─── Prime Gaming (v2.1) ──────────────────────
\x1b[32m✓\x1b[39m Logged in as Sven
    ✓ Foo Quest — claimed!
    ✓ Bar Saga — claimed on GOG (manual redeem)
    ✓ Old Game — already redeemed on GOG
  Summary: 2 claimed, 0 skipped
  [run] service=prime-gaming ok claimed=2 skipped=0 alreadyOwned=4
─── Epic Games (v2.5) ────────────────────────
    ✓ Mystery Game — already claimed
  ✗ CTA button never loaded for https://store.epicgames.com/de/p/x (Timeout) — skipping this game
    ✓ Baz Runner — claimed!
  Summary: 1 claimed, 0 skipped, 1 failed
  [run] service=epic-games ok claimed=1 skipped=0 failed=1 alreadyOwned=1
─── GOG (v2.3) ───────────────────────────────
  Summary: 0 claimed, 0 skipped
  [run] service=gog ok claimed=0 skipped=0
─── Steam (v2.1) ─────────────────────────────
`;
const agg = { services: 3, claimed: 3, skipped: 0, failed: 1, alreadyOwned: 5 };
const names = { 'prime-gaming': 'Prime Gaming', 'epic-games': 'Epic Games', gog: 'GOG', steam: 'Steam' };

const collect = text => { const c = createRunCollector(); text.split('\n').forEach(l => c.line(l)); return c.services(); };

t('collects claims and failures per service, ignores "already" lines', () => {
  const svcs = collect(LOG);
  const prime = svcs.find(s => s.id === 'prime-gaming');
  assert.deepEqual(prime.claimed, ['Foo Quest — claimed!', 'Bar Saga — claimed on GOG (manual redeem)']);
  assert.equal(prime.fields.alreadyOwned, 4);
  const epic = svcs.find(s => s.id === 'epic-games');
  assert.deepEqual(epic.claimed, ['Baz Runner — claimed!']);
  assert.equal(epic.failed.length, 1);
  assert.match(epic.failed[0], /^CTA button never loaded/);
  const steam = svcs.find(s => s.name === 'Steam');
  assert.equal(steam.fields, null, 'Steam never reported [run]');
});

t('always: totals, per-service lines, nothing new, did not finish', () => {
  const m = buildRunSummary({ services: collect(LOG), agg, mode: 'always', source: 'scheduler', durationSec: 245, nameFor: id => names[id], serviceNames: new Set(Object.values(names)) });
  assert.equal(m.title, 'Free Games Claimer — run finished with errors');
  assert.match(m.html, /^<b>Run complete<\/b> \(scheduler, 4 min\): 3 games claimed, 1 failed, 5 already owned/);
  assert.match(m.html, /<b>Prime Gaming<\/b><br>✓ Foo Quest — claimed!<br>✓ Bar Saga/);
  assert.match(m.html, /<b>Epic Games<\/b><br>✓ Baz Runner — claimed!<br>✗ CTA button never loaded/);
  assert.match(m.html, /<b>GOG<\/b><br>nothing new/);
  assert.match(m.html, /<b>Steam<\/b><br>did not finish/);
  assert.ok(!m.html.includes('Old Game') && !m.html.includes('Mystery Game'));
});

t('quiet run: always sends, activity stays silent', () => {
  const quiet = `─── GOG (v2.3) ───\n  [run] service=gog ok claimed=0 skipped=0 alreadyOwned=2\n`;
  const qa = { services: 1, claimed: 0, skipped: 0, failed: 0, alreadyOwned: 2 };
  const m = buildRunSummary({ services: collect(quiet), agg: qa, mode: 'always', nameFor: id => names[id] });
  assert.equal(m.title, 'Free Games Claimer — run summary');
  assert.match(m.html, /GOG<\/b><br>nothing new \(2 already owned\)/);
  assert.equal(buildRunSummary({ services: collect(quiet), agg: qa, mode: 'activity' }), null);
  assert.equal(buildRunSummary({ services: collect(quiet), agg: qa, mode: 'off' }), null);
});

t('activity sends on a claim and on a non-zero exit', () => {
  assert.ok(buildRunSummary({ services: collect(LOG), agg, mode: 'activity' }));
  const m = buildRunSummary({ services: [], agg: {}, mode: 'activity', exitCode: 1 });
  assert.match(m.html, /exited with code 1/);
});

t('sub-sections without a marker are skipped, crashed services kept', () => {
  const c = createRunCollector();
  ['─── Steam (v2.1) ───', '  [run] service=steam ok claimed=0 skipped=0', '─── Steam Points Shop (v1.0) ───', '─── GOG (v2.3) ───'].forEach(l => c.line(l));
  const m = buildRunSummary({ services: c.services(), agg: {}, mode: 'always', nameFor: id => names[id], serviceNames: new Set(Object.values(names)) });
  assert.ok(!m.html.includes('Points Shop'));
  assert.match(m.html, /<b>GOG<\/b><br>did not finish/);
});

t('HTML in titles is escaped, long lines clipped', () => {
  const c = createRunCollector();
  c.line('─── Epic Games (v2.5) ───');
  c.line(`    ✓ <b>Evil</b> & Co ${'x'.repeat(300)} — claimed!`);
  const m = buildRunSummary({ services: c.services(), agg: { claimed: 1 }, mode: 'always' });
  assert.ok(m.html.includes('&lt;b&gt;Evil&lt;/b&gt; &amp; Co'));
  assert.ok(c.services()[0].claimed[0].length <= 160);
});

t('AliExpress check-in: details instead of "nothing new", counted as check-in not game', () => {
  const ae = `─── AliExpress (v2.4) ───
Checking coins...
Total (coins): 1234
Collecting coins...
Collected coins for today!
Streak (days): 12
Tomorrow (coins): 5
Total (€): 0,12 €
Doing missions...
Quiz: right answer, +3 coins
Missions: 4 done, +23 coins
  Summary: 1 claimed, 0 skipped, 1234 coins
  [run] service=aliexpress ok claimed=1 skipped=0 coins=1234
`;
  const m = buildRunSummary({ services: collect(ae), agg: { services: 1, claimed: 1, skipped: 0, coins: 1234 }, mode: 'always', source: 'panel', durationSec: 23, nameFor: id => ({ aliexpress: 'AliExpress' })[id] });
  assert.match(m.html, /^<b>Run complete<\/b> \(panel, 23s\): 0 games claimed, 1 daily check-in/);
  assert.match(m.html, /<b>AliExpress<\/b><br>✓ daily coins collected · 4 missions \(\+23 coins\) · quiz: right answer, \+3 coins · balance 1,234 coins · 12-day streak · \+5 tomorrow/);
  assert.ok(!m.html.includes('nothing new'));
});

t('AliExpress already collected, unread values (NaN) skipped', () => {
  const ae = `─── AliExpress (v2.4) ───
Total (coins): 1240
No more coins to collect today!
Streak (days): NaN
  [run] service=aliexpress ok claimed=0 skipped=0 coins=1240
`;
  const m = buildRunSummary({ services: collect(ae), agg: { services: 1, claimed: 0 }, mode: 'always', nameFor: () => 'AliExpress' });
  assert.match(m.html, /AliExpress<\/b><br>daily coins already collected · balance 1,240 coins$/);
  assert.equal(buildRunSummary({ services: collect(ae), agg: { claimed: 0 }, mode: 'activity' }), null);
});

t('runner without "— claimed" lines still shows its count', () => {
  const c = createRunCollector();
  ['─── Steam (v2.1) ───', '  [run] service=steam ok claimed=2 skipped=0'].forEach(l => c.line(l));
  const m = buildRunSummary({ services: c.services(), agg: { claimed: 2 }, mode: 'always', nameFor: () => 'Steam' });
  assert.match(m.html, /2 games claimed/);
  assert.match(m.html, /<b>Steam<\/b><br>✓ 2 claimed/);
});

const muting = (...ids) => s => ids.includes(s.id) || ids.some(id => names[id] === s.name);
const AE = `─── AliExpress (v2.4) ───
Collected coins for today!
  [run] service=aliexpress ok claimed=1 skipped=0 coins=1234
`;

t('switched-off check-in service does not trigger activity, but games still do', () => {
  const quiet = '─── GOG (v2.3) ───\n  [run] service=gog ok claimed=0 skipped=0\n';
  assert.ok(buildRunSummary({ services: collect(quiet + AE), agg: { claimed: 1 }, mode: 'activity' }));
  assert.equal(buildRunSummary({ services: collect(quiet + AE), agg: { claimed: 1 }, mode: 'activity', isMuted: muting('aliexpress') }), null);
  const m = buildRunSummary({ services: collect(LOG + AE), agg: { ...agg, claimed: 4 }, mode: 'activity', nameFor: id => names[id], isMuted: muting('aliexpress') });
  assert.match(m.html, /: 3 games claimed, 1 failed/);
  assert.ok(!/AliExpress|check-in/.test(m.html));
});

t('switched-off service: claims and totals left out, failures and crashes kept', () => {
  const m = buildRunSummary({ services: collect(LOG), agg, mode: 'always', nameFor: id => names[id], serviceNames: new Set(Object.values(names)), isMuted: muting('prime-gaming', 'epic-games', 'steam') });
  assert.match(m.html, /: 0 games claimed, 1 failed/);
  assert.ok(!m.html.includes('Prime Gaming') && !m.html.includes('Baz Runner'));
  assert.match(m.html, /<b>Epic Games<\/b><br>✗ CTA button never loaded/);
  assert.match(m.html, /<b>Steam<\/b><br>did not finish/);
});

t('only switched-off services ran: silent unless something failed', () => {
  const o = { services: collect(AE), agg: { claimed: 1 }, mode: 'always', isMuted: muting('aliexpress') };
  assert.equal(buildRunSummary(o), null);
  assert.ok(buildRunSummary({ ...o, exitCode: 1 }));
  const c = collect('─── GOG (v2.3) ───\n  [run] service=gog ok claimed=1 skipped=0 failed=2\n');
  const m = buildRunSummary({ services: c, agg: { claimed: 1, failed: 2 }, mode: 'activity', isMuted: muting('gog') });
  assert.match(m.html, /✗ 2 failed$/);
});

console.log(`${passed} passed`);
