export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getJson(url, tries = 4) {
  let lastError = null;
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'GEMediaMigrator/1.0', Accept: 'application/json' },
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return { json: await res.json(), headers: res.headers };
    } catch (err) {
      lastError = err;
      await sleep(700 * attempt);
    }
  }
  throw lastError;
}
