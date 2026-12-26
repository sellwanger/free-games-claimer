// Per-service notification choice (fork addition, Settings → Notifications →
// Services). Stored as the list of services that are switched OFF, so a
// service added later notifies until the user unticks it. Pure module (no
// local imports), shared by util.js, the panel and the run summary.
//
// A switched-off service still reports problems (login expired, captcha,
// failed claim): it keeps claiming, so staying silent would hide that it
// stopped working. NOTIFY_LEVEL=off silences those too.

export const isMuted = (muted, id) => Array.isArray(muted) && muted.includes(id);

// Entries of a runner's game list that stay reportable for a switched-off
// service: failed claims plus whatever the runner marked `problem`.
export const isProblemEntry = g => !!g && (g.problem === true || String(g.status || '').startsWith('failed'));

// Should notify() drop this call? kind 'summary' = per-run result list,
// news = claims, new free items, pending redeems. Everything else is a problem.
export const dropsNotification = (muted, id, { kind, news } = {}) => isMuted(muted, id) && (kind === 'summary' || news === true);
