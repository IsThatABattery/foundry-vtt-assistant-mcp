import type { CampaignRepository } from './campaignRepository.js';
import type { NextHook } from './types.js';

export async function getNextHooks(repository: CampaignRepository, options: { currentLocationId?: string; currentLocationName?: string; limit?: number } = {}): Promise<NextHook[]> {
  const entries = await repository.listEntries();
  const current = options.currentLocationId
    ? await repository.getEntry(options.currentLocationId)
    : entries.find((e) => e.name.toLowerCase() === options.currentLocationName?.toLowerCase());
  const currentId = current?.id ?? options.currentLocationId;
  const related = currentId ? await repository.getRelatedEntries(currentId) : [];
  const relatedIds = new Map(related.map((r) => [r.entry.id, r.relation]));
  const interesting = new Set(['quest', 'lore', 'npc', 'encounter', 'scene']);

  return entries
    .filter((entry) => entry.id !== currentId)
    .map((entry) => {
      let score = 0;
      const reasons: string[] = [];
      if (entry.visibility === 'player_known' || entry.visibility === 'safe_handout') { score += 20; reasons.push('player-known'); }
      else score -= 100;
      if (interesting.has(entry.category)) { score += 8; reasons.push(`category:${entry.category}`); }
      if (entry.tags.includes('active')) { score += 10; reasons.push('active'); }
      if (entry.tags.includes('unresolved') || entry.tags.includes('clue')) { score += 12; reasons.push('unresolved/clue'); }
      const relation = relatedIds.get(entry.id);
      if (relation) { score += 30 + Math.round(relation.confidence * 10); reasons.push(`related to current location via ${relation.relation}`); }
      if (entry.updatedAt) score += Math.min(5, Math.max(0, Date.parse(entry.updatedAt) / 8.64e13));
      return { entry, score, reasons };
    })
    .filter((hook) => hook.score > 0 && hook.reasons.some((r) => /unresolved|active|related/.test(r)))
    .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name) || a.entry.id.localeCompare(b.entry.id))
    .slice(0, options.limit ?? 5);
}
