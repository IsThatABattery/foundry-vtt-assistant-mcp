import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonCampaignRepository } from '../src/campaignRepository.js';

let tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
  tempDirs = [];
});

describe('campaign repository', () => {
  it('persists entries, relations, player knowledge, and session logs', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'campaign-repo-'));
    tempDirs.push(dir);
    const repo = new JsonCampaignRepository(join(dir, 'campaign.db'));

    await repo.upsertEntries([{ id: 'loc1', foundryType: 'journal', foundryId: 'j1', name: 'Vallaki', aliases: [], category: 'location', visibility: 'gm_secret', summary: 'A troubled town', tags: ['town'], updatedAt: '2026-01-01T00:00:00.000Z' }]);
    await repo.upsertRelations([{ id: 'r1', fromId: 'quest1', toId: 'loc1', relation: 'quest_involves', confidence: 0.8, source: 'test' }]);
    await repo.markKnownToPlayers('loc1', { knownAt: '2026-01-02T00:00:00.000Z', source: 'gm' });
    await repo.addSessionLog({ id: 'slog1', title: 'Session 1', content: 'Met the burgomaster', createdAt: '2026-01-03T00:00:00.000Z', tags: ['session'] });

    const reopened = new JsonCampaignRepository(join(dir, 'campaign.db'));
    expect(await reopened.getEntry('loc1')).toMatchObject({ visibility: 'player_known', name: 'Vallaki' });
    expect(await reopened.getRelatedEntries('loc1')).toHaveLength(1);
    expect((await reopened.getSessionLogs())[0]).toMatchObject({ title: 'Session 1' });
  });
});
