import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { CampaignEntry, CampaignRelation, PlayerKnowledge, SessionLog } from './types.js';

interface Store {
  entries: CampaignEntry[];
  relations: CampaignRelation[];
  playerKnowledge: PlayerKnowledge[];
  sessionLogs: SessionLog[];
}

export interface CampaignRepository {
  upsertEntries(entries: CampaignEntry[]): Promise<void>;
  upsertRelations(relations: CampaignRelation[]): Promise<void>;
  listEntries(): Promise<CampaignEntry[]>;
  getEntry(id: string): Promise<CampaignEntry | undefined>;
  getRelatedEntries(id: string): Promise<Array<{ entry: CampaignEntry; relation: CampaignRelation }>>;
  markKnownToPlayers(entryId: string, meta?: { knownAt?: string; source?: string }): Promise<CampaignEntry>;
  addSessionLog(log: SessionLog): Promise<void>;
  getSessionLogs(): Promise<SessionLog[]>;
  replaceIndex(data: { entries?: CampaignEntry[]; relations?: CampaignRelation[] }): Promise<void>;
}

const emptyStore = (): Store => ({ entries: [], relations: [], playerKnowledge: [], sessionLogs: [] });

export class InMemoryCampaignRepository implements CampaignRepository {
  protected store: Store = emptyStore();

  async upsertEntries(entries: CampaignEntry[]): Promise<void> {
    for (const entry of entries) {
      const idx = this.store.entries.findIndex((e) => e.id === entry.id);
      if (idx >= 0) this.store.entries[idx] = { ...this.store.entries[idx], ...entry };
      else this.store.entries.push({ ...entry });
    }
    await this.persist();
  }

  async upsertRelations(relations: CampaignRelation[]): Promise<void> {
    for (const relation of relations) {
      const idx = this.store.relations.findIndex((r) => r.id === relation.id);
      if (idx >= 0) this.store.relations[idx] = { ...this.store.relations[idx], ...relation };
      else this.store.relations.push({ ...relation });
    }
    await this.persist();
  }

  async listEntries(): Promise<CampaignEntry[]> {
    return [...this.store.entries].sort((a, b) => a.id.localeCompare(b.id));
  }

  async getEntry(id: string): Promise<CampaignEntry | undefined> {
    return this.store.entries.find((e) => e.id === id);
  }

  async getRelatedEntries(id: string): Promise<Array<{ entry: CampaignEntry; relation: CampaignRelation }>> {
    const rows = this.store.relations
      .filter((r) => r.fromId === id || r.toId === id)
      .map((relation) => {
        const otherId = relation.fromId === id ? relation.toId : relation.fromId;
        const entry = this.store.entries.find((e) => e.id === otherId) ?? {
          id: otherId,
          foundryType: 'journal' as const,
          foundryId: otherId,
          name: otherId,
          aliases: [],
          category: 'unknown' as const,
          visibility: 'gm_secret' as const,
          summary: '',
          tags: [],
          updatedAt: ''
        };
        return { entry, relation };
      })
      .filter((row): row is { entry: CampaignEntry; relation: CampaignRelation } => Boolean(row));
    return rows.sort((a, b) => b.relation.confidence - a.relation.confidence || a.entry.name.localeCompare(b.entry.name));
  }

  async markKnownToPlayers(entryId: string, meta: { knownAt?: string; source?: string } = {}): Promise<CampaignEntry> {
    const entry = this.store.entries.find((e) => e.id === entryId);
    if (!entry) throw new Error(`Campaign entry not found: ${entryId}`);
    entry.visibility = 'player_known';
    entry.updatedAt = meta.knownAt ?? new Date().toISOString();
    const existing = this.store.playerKnowledge.find((k) => k.entryId === entryId);
    const knowledge = { entryId, knownAt: meta.knownAt ?? new Date().toISOString(), source: meta.source ?? 'mcp' };
    if (existing) Object.assign(existing, knowledge);
    else this.store.playerKnowledge.push(knowledge);
    await this.persist();
    return entry;
  }

  async addSessionLog(log: SessionLog): Promise<void> {
    const idx = this.store.sessionLogs.findIndex((l) => l.id === log.id);
    if (idx >= 0) this.store.sessionLogs[idx] = { ...this.store.sessionLogs[idx], ...log };
    else this.store.sessionLogs.push({ ...log });
    await this.persist();
  }

  async getSessionLogs(): Promise<SessionLog[]> {
    return [...this.store.sessionLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async replaceIndex(data: { entries?: CampaignEntry[]; relations?: CampaignRelation[] }): Promise<void> {
    this.store.entries = [...(data.entries ?? [])];
    this.store.relations = [...(data.relations ?? [])];
    await this.persist();
  }

  protected async persist(): Promise<void> {}
}

export class JsonCampaignRepository extends InMemoryCampaignRepository {
  constructor(private readonly dbPath: string) {
    super();
  }

  private async load(): Promise<void> {
    try {
      const raw = await readFile(this.dbPath, 'utf8');
      this.store = { ...emptyStore(), ...JSON.parse(raw) };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') throw error;
      this.store = emptyStore();
    }
  }

  protected override async persist(): Promise<void> {
    await mkdir(dirname(this.dbPath), { recursive: true });
    await writeFile(this.dbPath, JSON.stringify(this.store, null, 2));
  }

  override async upsertEntries(entries: CampaignEntry[]): Promise<void> { await this.load(); await super.upsertEntries(entries); }
  override async upsertRelations(relations: CampaignRelation[]): Promise<void> { await this.load(); await super.upsertRelations(relations); }
  override async listEntries(): Promise<CampaignEntry[]> { await this.load(); return super.listEntries(); }
  override async getEntry(id: string): Promise<CampaignEntry | undefined> { await this.load(); return super.getEntry(id); }
  override async getRelatedEntries(id: string): Promise<Array<{ entry: CampaignEntry; relation: CampaignRelation }>> { await this.load(); return super.getRelatedEntries(id); }
  override async markKnownToPlayers(entryId: string, meta: { knownAt?: string; source?: string } = {}): Promise<CampaignEntry> { await this.load(); return super.markKnownToPlayers(entryId, meta); }
  override async addSessionLog(log: SessionLog): Promise<void> { await this.load(); await super.addSessionLog(log); }
  override async getSessionLogs(): Promise<SessionLog[]> { await this.load(); return super.getSessionLogs(); }
  override async replaceIndex(data: { entries?: CampaignEntry[]; relations?: CampaignRelation[] }): Promise<void> { await this.load(); await super.replaceIndex(data); }
}
