import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { FoundryBridgeServer } from '../src/bridgeServer.js';

const token = 'test-token';
let servers: FoundryBridgeServer[] = [];

async function start(port: number) {
  const server = new FoundryBridgeServer({ host: '127.0.0.1', port, token, requestTimeoutMs: 1000 });
  await server.listen();
  servers.push(server);
  return server;
}

afterEach(async () => {
  await Promise.all(servers.map((server) => server.close()));
  servers = [];
});

describe('FoundryBridgeServer', () => {
  it('rejects unauthorized HTTP requests', async () => {
    await start(32131);
    const response = await fetch('http://127.0.0.1:32131/api/context');
    expect(response.status).toBe(401);
  });

  it('returns 503 when no Foundry websocket is connected', async () => {
    await start(32132);
    const response = await fetch('http://127.0.0.1:32132/api/context', { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status).toBe(503);
  });

  it('forwards authorized HTTP requests to the connected Foundry websocket', async () => {
    await start(32133);
    const ws = new WebSocket(`ws://127.0.0.1:32133/ws?token=${token}`);
    await new Promise<void>((resolve) => ws.once('open', () => resolve()));
    ws.on('message', (data) => {
      const request = JSON.parse(data.toString());
      ws.send(JSON.stringify({ type: 'response', id: request.id, status: 200, body: { method: request.method, path: request.path, body: request.body } }));
    });

    const response = await fetch('http://127.0.0.1:32133/api/search', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Vallaki' })
    });

    await expect(response.json()).resolves.toEqual({ method: 'POST', path: '/api/search', body: { query: 'Vallaki' } });
    ws.close();
  });
});
