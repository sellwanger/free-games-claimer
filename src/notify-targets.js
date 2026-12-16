// Notification targets = the free-form apprise URL list (NOTIFY) plus
// targets built from dedicated Settings fields (fork additions: Matrix, XMPP, Telegram).
// Pure module, no local imports, so config.js, util.js and the panel can
// all use it without import cycles.

// Split the NOTIFY value the same way util.js notify() does: newlines and
// commas only, never bare whitespace (feldorn#44).
export function splitNotifyUrls(raw) {
  return String(raw || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
}

// Build an apprise Matrix URL from the Settings → Notifications → Matrix
// fields, or '' when Matrix isn't fully configured.
//   homeserver: "matrix.org", "https://matrix.example.org",
//               "matrix.example.org:8448" or "http://localhost:8008"
//   room:       "#alias:example.org" or "!roomid:example.org"
//               (several rooms comma/space separated)
//   token:      access token of the sending account
// https (matrixs://) unless the homeserver explicitly says http://.
export function matrixAppriseUrl(n = {}) {
  let hs = String(n.matrixHomeserver || '').trim();
  const rooms = String(n.matrixRoom || '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
  const token = String(n.matrixToken || '').trim();
  if (!hs || !rooms.length || !token) return '';
  let scheme = 'matrixs';
  const m = /^(https?):\/\//i.exec(hs);
  if (m) {
    if (m[1].toLowerCase() === 'http') scheme = 'matrix';
    hs = hs.slice(m[0].length);
  }
  hs = hs.replace(/\/.*$/, ''); // host[:port] only
  if (!hs) return '';
  const enc = s => encodeURIComponent(s);
  return `${scheme}://${enc(token)}@${hs}/${rooms.map(enc).join('/')}`;
}

// Build an apprise XMPP URL from the Settings → Notifications → XMPP
// fields, or '' when XMPP isn't fully configured.
//   jid:      sending account, "fgcbot@example.org"
//   password: its password (XMPP has no access tokens)
//   to:       recipients, comma/space separated: "sven@example.org" for a
//             direct message, "#games@conference.example.org" (or a JID
//             starting with "#") to post into a group chat (MUC)
//   server:   optional "host[:port]" when the server isn't reachable under
//             the JID's domain
// Always xmpps:// (STARTTLS); the full JID goes in as user so a separate
// server host doesn't change the account's domain.
export function xmppAppriseUrl(n = {}) {
  const jid = String(n.xmppJid || '').trim().replace(/^xmpp:/i, '');
  const password = String(n.xmppPassword || '');
  const to = String(n.xmppTo || '').split(/[\s,]+/).map(s => s.trim().replace(/^xmpp:/i, '')).filter(Boolean);
  const at = jid.indexOf('@');
  if (at < 1 || at === jid.length - 1 || !password || !to.length) return '';
  const domain = jid.slice(at + 1).replace(/\/.*$/, ''); // drop a /resource
  let server = String(n.xmppServer || '').trim().replace(/^[a-z]+:\/\//i, '').replace(/\/.*$/, '');
  const host = server || domain;
  const enc = s => encodeURIComponent(s);
  const target = t => (t.startsWith('#') ? '%23' + enc(t.slice(1)) : enc(t));
  return `xmpps://${enc(jid.replace(/\/.*$/, ''))}:${enc(password)}@${host}/${to.map(target).join('/')}`;
}

// Build an apprise Telegram URL from the Settings → Notifications →
// Telegram fields, or '' when Telegram isn't fully configured.
//   token: bot token from @BotFather, "123456789:AAH…"
//   chat:  chat IDs, comma/space separated: 987654321 (you), -100… (a
//          group or channel), @channelname, or "-100…:42" for a forum topic
export function telegramAppriseUrl(n = {}) {
  const token = String(n.telegramToken || '').trim().replace(/^bot/i, '');
  const chats = String(n.telegramChatId || '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token) || !chats.length) return '';
  const target = c => c.replace(/^@/, '%40');
  return `tgram://${token}/${chats.map(target).join('/')}`;
}

// All apprise target URLs for an `effective.notifications` object.
export function notifyTargets(n = {}) {
  const urls = splitNotifyUrls(n.notify);
  const mx = matrixAppriseUrl(n);
  if (mx) urls.push(mx);
  const xm = xmppAppriseUrl(n);
  if (xm) urls.push(xm);
  const tg = telegramAppriseUrl(n);
  if (tg) urls.push(tg);
  return urls;
}

// NOTIFY-compatible string (newline separated) or '' — what cfg.notify holds.
export function notifyTargetsString(n = {}) {
  return notifyTargets(n).join('\n');
}
