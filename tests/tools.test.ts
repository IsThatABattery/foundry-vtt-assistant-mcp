import { describe, expect, it } from 'vitest';
import { createToolHandlers, toolDefinitions } from '../src/tools.js';
import { InMemoryCampaignRepository } from '../src/campaignRepository.js';

const foundry = {
  search: async (input: unknown) => ({ route: 'search', input }),
  getDocument: async (input: unknown) => ({ route: 'getDocument', input }),
  getCurrentContext: async () => ({ scene: { id: 's1', name: 'Town Square' } }),
  showJournalToPlayers: async (input: unknown) => ({ route: 'showJournal', input }),
  postChatMessage: async (input: unknown) => ({ route: 'chat', input }),
  activateScene: async (input: unknown) => ({ route: 'scene', input }),
  createSessionNote: async (input: unknown) => ({ route: 'createNote', input }),
  appendSessionNote: async (input: unknown) => ({ route: 'appendNote', input }),
  exportIndex: async () => ({ entries: [], relations: [] })
};

describe('MCP tool registry and handlers', () => {
  it('exposes all MVP tool names', () => {
    expect(toolDefinitions.map((t) => t.name).sort()).toEqual([
      'foundry_activate_scene',
      'foundry_append_session_note',
      'foundry_create_session_note',
      'foundry_get_current_context',
      'foundry_get_document',
      'foundry_get_next_hooks',
      'foundry_get_related_entries',
      'foundry_mark_known_to_players',
      'foundry_post_chat_message',
      'foundry_reindex_campaign',
      'foundry_search',
      'foundry_show_journal_to_players'
    ].sort());
  });

  it('validates foundry_search input', async () => {
    const handlers = createToolHandlers({ foundry, repository: new InMemoryCampaignRepository() });
    await expect(handlers.foundry_search({ query: '', limit: 1 })).rejects.toThrow(/query/);
    await expect(handlers.foundry_search({ query: 'Strahd', limit: 2 })).resolves.toMatchObject({ route: 'search' });
  });

  it('rejects player-visible tools without explicit user intent text', async () => {
    const handlers = createToolHandlers({ foundry, repository: new InMemoryCampaignRepository() });
    await expect(handlers.foundry_post_chat_message({ message: 'Hi players', mode: 'public' })).rejects.toThrow(/explicit user intent/i);
    await expect(handlers.foundry_show_journal_to_players({ journalId: 'j1' })).rejects.toThrow(/explicit user intent/i);
  });

  it('sets requireExplicitUserIntent on player-visible payloads when intent is explicit', async () => {
    const handlers = createToolHandlers({ foundry, repository: new InMemoryCampaignRepository() });
    const result = await handlers.foundry_show_journal_to_players({ journalId: 'j1', explicitUserIntent: 'GM explicitly asked to show this handout to players' });
    expect(result).toMatchObject({ route: 'showJournal', input: { journalId: 'j1', requireExplicitUserIntent: true } });
  });

  it('allows GM-only scene activation but gates player scene activation', async () => {
    const handlers = createToolHandlers({ foundry, repository: new InMemoryCampaignRepository() });
    await expect(handlers.foundry_activate_scene({ sceneId: 's1', activateForPlayers: false })).resolves.toMatchObject({ route: 'scene' });
    await expect(handlers.foundry_activate_scene({ sceneId: 's1', activateForPlayers: true })).rejects.toThrow(/explicit user intent/i);
    await expect(handlers.foundry_activate_scene({ sceneId: 's1', activateForPlayers: true, explicitUserIntent: 'GM explicitly asked to activate this scene for players' })).resolves.toMatchObject({ route: 'scene' });
  });
});
