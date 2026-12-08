import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchBoundedMetadataText } from './boundedMetadataFetch';

test('does not follow provider redirects', async () => {
  let receivedRedirect: RequestRedirect | undefined;
  const result = await fetchBoundedMetadataText(
    'https://provider.example/oembed',
    {},
    1024,
    async (_input, init) => {
      receivedRedirect = init?.redirect;
      return new Response(null, {
        status: 302,
        headers: { location: 'http://127.0.0.1:8080/admin' },
      });
    },
  );

  assert.equal(receivedRedirect, 'manual');
  assert.equal(result, null);
});

test('rejects responses whose declared or streamed size exceeds the limit', async () => {
  const declared = await fetchBoundedMetadataText(
    'https://provider.example/data',
    {},
    4,
    async () => new Response('12345', {
      headers: { 'content-length': '5' },
    }),
  );
  assert.equal(declared, null);

  const streamed = await fetchBoundedMetadataText(
    'https://provider.example/data',
    {},
    4,
    async () => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('123'));
        controller.enqueue(new TextEncoder().encode('45'));
        controller.close();
      },
    })),
  );
  assert.equal(streamed, null);
});

test('returns bounded metadata text and content type', async () => {
  const result = await fetchBoundedMetadataText(
    'https://provider.example/data',
    {},
    32,
    async () => new Response('{"title":"KidTok"}', {
      headers: { 'content-type': 'application/json' },
    }),
  );

  assert.deepEqual(result, {
    status: 200,
    contentType: 'application/json',
    text: '{"title":"KidTok"}',
  });
});
