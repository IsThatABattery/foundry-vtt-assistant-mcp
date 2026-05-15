import { describe, expect, it } from 'vitest';
import { InMemoryCampaignRepository } from '../src/campaignRepository.js';
import { getNextHooks } from '../src/nextHooks.js';

const base = { foundryType: 'journal' as const, foundryId: 'x', aliases: [], visibility: 'gm_secret' as const, tags: [], updatedAt: '2026-01-01T00:00:00.000Z' };

describe('next-hooks heuristic', () => {
  it('ranks unresolved player-known quests/clues related to current location deterministically', async () => {
    const repo = new InMemoryCampaignRepository();
    await repo.upsertEntries([
      { ...base, id: 'loc', name: 'Vallaki', category: 'location', summary: 'town', visibility: 'player_known' },
      { ...base, id: 'quest-near', name: 'Missing Bones', category: 'quest', summary: 'recover bones', visibility: 'player_known', tags: ['active', 'unresolved'], updatedAt: '2026-01-03T00:00:00.000Z' },
      { ...base, id: 'clue-near', name: 'Blue Water Rumor', category: 'lore', summary: 'ravens know more', visibility: 'player_known', tags: ['clue', 'unresolved'], updatedAt: '2026-01-04T00:00:00.000Z' },
      { ...base, id: 'secret', name: 'Amber Temple Secret', category: 'quest', summary: 'too secret', visibility: 'gm_secret', tags: ['active', 'unresolved'], updatedAt: '2026-01-05T00:00:00.000Z' }
    ]);
    await repo.upsertRelations([
      { id: 'r1', fromId: 'quest-near', toId: 'loc', relation: 'quest_involves', confidence: 0.9, source: 'test' },
      { id: 'r2', fromId: 'clue-near', toId: 'loc', relation: 'clue_points_to', confidence: 0.7, source: 'test' }
    ]);

    const hooks = await getNextHooks(repo, { currentLocationId: 'loc', limit: 3 });

    expect(hooks.map((h) => h.entry.id)).toEqual(['quest-near', 'clue-near']);
    expect(hooks[0].reasons.join(' ')).toMatch(/current location|unresolved|player-known/i);
  });
});
