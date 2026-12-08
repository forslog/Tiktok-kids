export interface BoundedMetadataResponse {
  status: number;
  contentType: string;
  text: string;
}

/**
 * Fetch public metadata without following redirects and without buffering an
 * unbounded response. Callers must pass a URL produced by the platform parser
 * or a fixed provider endpoint, never a raw user-supplied URL.
 */
export async function fetchBoundedMetadataText(
  url: string,
  init: RequestInit,
  maxBytes: number,
  fetcher: typeof fetch = fetch,
): Promise<BoundedMetadataResponse | null> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new RangeError('maxBytes must be a positive safe integer');
  }

  let response: Response;
  try {
    response = await fetcher(url, { ...init, redirect: 'manual' });
  } catch {
    return null;
  }

  if ((response.status >= 300 && response.status < 400) || !response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }

  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }

  const reader = response.body?.getReader();
  if (!reader) return null;

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    status: response.status,
    contentType: response.headers.get('content-type') || '',
    text: new TextDecoder().decode(bytes),
  };
}
