import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import WebSocket, { WebSocketServer } from 'ws';

export interface BridgeServerOptions {
  host?: string;
  port?: number;
  token: string;
  requestTimeoutMs?: number;
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

interface BridgeResponseMessage {
  type: 'response';
  id: string;
  status: number;
  body?: unknown;
  error?: string;
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('error', reject);
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve(undefined);
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error(`Invalid JSON request body: ${(error as Error).message}`));
      }
    });
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

function extractBearer(req: IncomingMessage): string | undefined {
  const value = req.headers.authorization;
  if (!value) return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(Array.isArray(value) ? value[0] : value);
  return match?.[1];
}

export class FoundryBridgeServer {
  private readonly server: http.Server;
  private readonly wss: WebSocketServer;
  private readonly pending = new Map<string, PendingRequest>();
  private foundrySocket?: WebSocket;

  constructor(private readonly options: BridgeServerOptions) {
    if (!options.token) throw new Error('Bridge token is required');
    this.server = http.createServer((req, res) => void this.handleHttp(req, res));
    this.wss = new WebSocketServer({ noServer: true });
    this.server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`);
      if (url.pathname !== '/ws' || url.searchParams.get('token') !== this.options.token) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      this.wss.handleUpgrade(req, socket, head, (ws) => this.attachFoundrySocket(ws));
    });
  }

  listen(): Promise<void> {
    const host = this.options.host ?? '127.0.0.1';
    const port = this.options.port ?? 31131;
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, host, () => {
        this.server.off('error', reject);
        resolve();
      });
    });
  }

  close(): Promise<void> {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Bridge server closed'));
    }
    this.pending.clear();
    this.wss.close();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }

  private attachFoundrySocket(ws: WebSocket) {
    this.foundrySocket?.close(1012, 'Replaced by newer Foundry module connection');
    this.foundrySocket = ws;
    ws.on('message', (data) => this.handleWsMessage(data.toString('utf8')));
    ws.on('close', () => {
      if (this.foundrySocket === ws) this.foundrySocket = undefined;
    });
  }

  private handleWsMessage(raw: string) {
    let message: BridgeResponseMessage;
    try {
      message = JSON.parse(raw) as BridgeResponseMessage;
    } catch {
      return;
    }
    if (message.type !== 'response') return;
    const pending = this.pending.get(message.id);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pending.delete(message.id);
    if (message.error || message.status >= 400) {
      pending.reject(new Error(message.error ?? `Foundry module returned ${message.status}`));
    } else {
      pending.resolve(message.body);
    }
  }

  private async handleHttp(req: IncomingMessage, res: ServerResponse) {
    try {
      if (req.url === '/bridge/health') {
        return sendJson(res, 200, { ok: true, foundryConnected: this.foundrySocket?.readyState === WebSocket.OPEN });
      }
      if (extractBearer(req) !== this.options.token) {
        return sendJson(res, 401, { error: 'Unauthorized' });
      }
      const socket = this.foundrySocket;
      if (!socket || socket.readyState !== socket.OPEN) {
        return sendJson(res, 503, { error: 'Foundry module websocket is not connected' });
      }
      const id = randomUUID();
      const body = await readBody(req);
      const result = await new Promise<unknown>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pending.delete(id);
          reject(new Error('Timed out waiting for Foundry module response'));
        }, this.options.requestTimeoutMs ?? 30_000);
        this.pending.set(id, { resolve, reject, timer });
        socket.send(JSON.stringify({
          type: 'request',
          id,
          method: req.method ?? 'GET',
          path: new URL(req.url ?? '/', 'http://127.0.0.1').pathname,
          headers: { authorization: `Bearer ${this.options.token}`, 'content-type': 'application/json' },
          body
        }));
      });
      sendJson(res, 200, result);
    } catch (error) {
      sendJson(res, 500, { error: (error as Error).message });
    }
  }
}

export async function startFoundryBridgeServer(options: BridgeServerOptions): Promise<FoundryBridgeServer> {
  const server = new FoundryBridgeServer(options);
  await server.listen();
  return server;
}
