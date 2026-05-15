export interface FoundryClientOptions {
  baseUrl?: string;
  token?: string;
  fetchImpl?: typeof fetch;
  allowMissingTokenForTests?: boolean;
}

export class FoundryClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: FoundryClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? process.env.FOUNDRY_ASSISTANT_URL ?? 'http://127.0.0.1:31131').replace(/\/+$/, '');
    const token = options.token ?? process.env.FOUNDRY_ASSISTANT_TOKEN;
    if (!token && !options.allowMissingTokenForTests) {
      throw new Error('FOUNDRY_ASSISTANT_TOKEN is required for live Foundry API calls');
    }
    this.token = token ?? '';
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json'
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const text = await response.text();
    const payload = text ? JSON.parse(text) : null;
    if (!response.ok) throw new Error(`Foundry API ${method} ${path} failed (${response.status}): ${text}`);
    return payload as T;
  }

  health() { return this.request('GET', '/health'); }
  getCurrentContext() { return this.request('GET', '/api/context'); }
  search(input: { query: string; types?: string[]; limit?: number }) { return this.request('POST', '/api/search', input); }
  getDocument(input: { type: string; id?: string; name?: string }) { return this.request('POST', '/api/document/get', input); }
  showJournalToPlayers(input: { journalId: string; pageId?: string; users?: string[]; requireExplicitUserIntent: true }) { return this.request('POST', '/api/journal/show', input); }
  postChatMessage(input: { message: string; mode: 'public' | 'gm' | 'whisper'; users?: string[]; requireExplicitUserIntent: true }) { return this.request('POST', '/api/chat/post', input); }
  activateScene(input: { sceneId: string; sceneName?: string; activateForPlayers?: boolean; requireExplicitUserIntent: true }) { return this.request('POST', '/api/scene/activate', input); }
  createSessionNote(input: { title: string; content: string; folder?: string; tags?: string[] }) { return this.request('POST', '/api/note/create', input); }
  appendSessionNote(input: { journalId: string; content: string }) { return this.request('POST', '/api/note/append', input); }
  exportIndex() { return this.request('GET', '/api/index/export'); }
}
