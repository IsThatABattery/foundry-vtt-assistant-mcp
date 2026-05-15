import { describe, expect, it } from 'vitest';
import { FoundryClient } from '../src/foundryClient.js';

describe('FoundryClient', () => {
  it('constructs authorized JSON requests to Foundry endpoints', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify({ ok: true, echoed: JSON.parse(String(init?.body)) }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };

    const client = new FoundryClient({ baseUrl: 'http://foundry.local/', token: 'secret', fetchImpl });
    const result = await client.search({ query: 'Vallaki', types: ['journal'], limit: 3 });

    expect(result).toEqual({ ok: true, echoed: { query: 'Vallaki', types: ['journal'], limit: 3 } });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('http://foundry.local/api/search');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.headers).toMatchObject({
      Authorization: 'Bearer secret',
      'Content-Type': 'application/json'
    });
  });

  it('requires a token for live calls', () => {
    expect(() => new FoundryClient({ baseUrl: 'http://127.0.0.1:31131' })).toThrow(/FOUNDRY_ASSISTANT_TOKEN/);
  });

  it('adds explicit intent flag for player-visible calls', async () => {
    const calls: RequestInit[] = [];
    const fetchImpl: typeof fetch = async (_url, init) => {
      calls.push(init ?? {});
      return new Response(JSON.stringify({ auditId: 'a1' }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const client = new FoundryClient({ baseUrl: 'http://127.0.0.1:31131', token: 't', fetchImpl });

    await client.postChatMessage({ message: 'hello', mode: 'public', requireExplicitUserIntent: true });

    expect(JSON.parse(String(calls[0].body))).toMatchObject({ requireExplicitUserIntent: true });
  });
});
