const TIKTOK_HOSTS = ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'];
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function isAllowedTikTokUrl(value: URL): boolean {
  const hostname = value.hostname.toLowerCase();
  return value.protocol === 'https:' &&
    value.username === '' && value.password === '' && value.port === '' &&
    TIKTOK_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

/** Resolve TikTok share URLs without following untrusted redirects automatically. */
export async function resolveTikTokShortUrl(
  rawUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<string | null> {
  let current: URL;
  try {
    current = new URL(rawUrl);
  } catch {
    return null;
  }
  if (!isAllowedTikTokUrl(current)) return null;

  for (let hop = 0; hop < 5; hop += 1) {
    let response: Response;
    try {
      response = await fetcher(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KidTokBot/1.0)', Accept: 'text/html' },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      return null;
    }

    if (!REDIRECT_STATUSES.has(response.status)) {
      await response.body?.cancel().catch(() => undefined);
      return response.ok ? current.toString() : null;
    }

    const location = response.headers.get('location');
    await response.body?.cancel().catch(() => undefined);
    if (!location) return null;

    let next: URL;
    try {
      next = new URL(location, current);
    } catch {
      return null;
    }
    if (!isAllowedTikTokUrl(next)) return null;
    current = next;
  }

  return null;
}
