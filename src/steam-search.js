// Fetch with retry for Steam's search endpoint. One dropped connection
// ("socket hang up") used to end discovery for the whole run, so every
// attempt opens a fresh request and transient answers get another try.
//
// No local imports, so it is unit-tested in Node (test/steam-search.js).

// Worth another try: rate limit and server-side errors.
export const isTransientStatus = status => status === 429 || status >= 500;

/**
 * @param {() => Promise<{ status: number, text: string }>} request  one attempt; throws on a network error.
 * @param {object} opts
 * @param {number[]} [opts.backoffMs]  wait before each retry; its length is the number of retries.
 * @param {(ms: number) => Promise<unknown>} opts.sleep
 * @param {(reason: string, waitMs: number, attempt: number, attempts: number) => void} [opts.onRetry]
 * @returns {Promise<{ status: number, text: string }>}  the last answer, also when it is still an error status.
 */
export async function fetchWithRetry(request, { backoffMs = [5000, 15000], sleep, onRetry = () => {} }) {
  const attempts = backoffMs.length + 1;
  for (let attempt = 1; ; attempt++) {
    let reason;
    try {
      const res = await request();
      if (!isTransientStatus(res.status) || attempt === attempts) return res;
      reason = `HTTP ${res.status}`;
    } catch (e) {
      if (attempt === attempts) throw e;
      reason = String(e?.message || e).split('\n')[0];
    }
    const wait = backoffMs[attempt - 1];
    onRetry(reason, wait, attempt, attempts);
    await sleep(wait);
  }
}
