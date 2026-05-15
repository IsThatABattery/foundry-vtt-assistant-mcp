import { z } from 'zod';
import { getNextHooks } from './nextHooks.js';
import type { CampaignRepository } from './campaignRepository.js';

const nonEmpty = z.string().min(1);
const explicitIntent = z.string().min(8).regex(/\b(explicit|asked|show|send|post|activate|players?)\b/i, 'explicit user intent must indicate the GM asked for this player-visible action');

export const toolDefinitions = [
  {
    name: 'foundry_search',
    description: 'Search private Foundry documents.',
    inputSchema: { query: nonEmpty, types: z.array(z.string()).optional(), limit: z.number().int().positive().max(50).optional() }
  },
  {
    name: 'foundry_get_document',
    description: 'Get a Foundry document by type/id or name.',
    inputSchema: { type: nonEmpty, id: z.string().optional(), name: z.string().optional() }
  },
  { name: 'foundry_get_current_context', description: 'Get current Foundry scene/combat/user context.', inputSchema: {} },
  {
    name: 'foundry_show_journal_to_players',
    description: 'Show a journal/page to players; requires explicit user intent.',
    inputSchema: { journalId: nonEmpty, pageId: z.string().optional(), users: z.array(z.string()).optional(), explicitUserIntent: z.string().optional() }
  },
  {
    name: 'foundry_post_chat_message',
    description: 'Post a chat message; public/whisper requires explicit user intent.',
    inputSchema: { message: nonEmpty, mode: z.enum(['public', 'gm', 'whisper']).optional(), users: z.array(z.string()).optional(), explicitUserIntent: z.string().optional() }
  },
  {
    name: 'foundry_activate_scene',
    description: 'Activate a scene. Player activation requires explicit user intent.',
    inputSchema: { sceneId: nonEmpty.optional(), sceneName: z.string().optional(), activateForPlayers: z.boolean().optional(), explicitUserIntent: z.string().optional() }
  },
  {
    name: 'foundry_create_session_note',
    description: 'Create a GM session note.',
    inputSchema: { title: nonEmpty, content: nonEmpty, folder: z.string().optional(), tags: z.array(z.string()).optional() }
  },
  {
    name: 'foundry_append_session_note',
    description: 'Append content to a session note.',
    inputSchema: { journalId: nonEmpty, content: nonEmpty }
  },
  { name: 'foundry_reindex_campaign', description: 'Export and store Foundry campaign index locally.', inputSchema: {} },
  { name: 'foundry_get_related_entries', description: 'Get locally indexed related campaign entries.', inputSchema: { entryId: nonEmpty } },
  {
    name: 'foundry_get_next_hooks',
    description: 'Suggest deterministic next hooks from local campaign index.',
    inputSchema: { currentLocationId: z.string().optional(), currentLocationName: z.string().optional(), limit: z.number().int().positive().max(20).optional() }
  },
  {
    name: 'foundry_mark_known_to_players',
    description: 'Mark local indexed entry as known to players.',
    inputSchema: { entryId: nonEmpty, source: z.string().optional(), knownAt: z.string().optional() }
  }
] as const;

type FoundryLike = Record<string, (...args: any[]) => Promise<any>>;

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input ?? {});
  if (!result.success) throw new Error(result.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '));
  return result.data;
}

function requireExplicit(input: { explicitUserIntent?: string }) {
  if (!input.explicitUserIntent) throw new Error('Player-visible action requires explicit user intent from the GM/user');
  parse(z.object({ explicitUserIntent: explicitIntent }), input);
}

export function createToolHandlers({ foundry, repository }: { foundry: FoundryLike; repository: CampaignRepository }) {
  return {
    foundry_search: async (input: unknown) => foundry.search(parse(z.object({ query: nonEmpty, types: z.array(z.string()).optional(), limit: z.number().int().positive().max(50).default(10) }), input)),
    foundry_get_document: async (input: unknown) => foundry.getDocument(parse(z.object({ type: nonEmpty, id: z.string().optional(), name: z.string().optional() }).refine((v) => v.id || v.name, 'id or name is required'), input)),
    foundry_get_current_context: async () => foundry.getCurrentContext(),
    foundry_show_journal_to_players: async (input: unknown) => {
      const data = parse(z.object({ journalId: nonEmpty, pageId: z.string().optional(), users: z.array(z.string()).optional(), explicitUserIntent: z.string().optional() }), input);
      requireExplicit(data);
      return foundry.showJournalToPlayers({ journalId: data.journalId, pageId: data.pageId, users: data.users, requireExplicitUserIntent: true });
    },
    foundry_post_chat_message: async (input: unknown) => {
      const data = parse(z.object({ message: nonEmpty, mode: z.enum(['public', 'gm', 'whisper']).default('public'), users: z.array(z.string()).optional(), explicitUserIntent: z.string().optional() }), input);
      if (data.mode !== 'gm') requireExplicit(data);
      return foundry.postChatMessage({ message: data.message, mode: data.mode, users: data.users, requireExplicitUserIntent: true });
    },
    foundry_activate_scene: async (input: unknown) => {
      const data = parse(z.object({ sceneId: z.string().optional(), sceneName: z.string().optional(), activateForPlayers: z.boolean().default(false), explicitUserIntent: z.string().optional() }).refine((v) => v.sceneId || v.sceneName, 'sceneId or sceneName is required'), input);
      if (data.activateForPlayers) requireExplicit(data);
      return foundry.activateScene({ sceneId: data.sceneId, sceneName: data.sceneName, activateForPlayers: data.activateForPlayers, requireExplicitUserIntent: true });
    },
    foundry_create_session_note: async (input: unknown) => foundry.createSessionNote(parse(z.object({ title: nonEmpty, content: nonEmpty, folder: z.string().default('Hermes Session Notes'), tags: z.array(z.string()).default(['session']) }), input)),
    foundry_append_session_note: async (input: unknown) => foundry.appendSessionNote(parse(z.object({ journalId: nonEmpty, content: nonEmpty }), input)),
    foundry_reindex_campaign: async () => {
      const exported = await foundry.exportIndex();
      await repository.replaceIndex({ entries: exported.entries ?? [], relations: exported.relations ?? [] });
      return { indexedEntries: exported.entries?.length ?? 0, indexedRelations: exported.relations?.length ?? 0 };
    },
    foundry_get_related_entries: async (input: unknown) => repository.getRelatedEntries(parse(z.object({ entryId: nonEmpty }), input).entryId),
    foundry_get_next_hooks: async (input: unknown) => getNextHooks(repository, parse(z.object({ currentLocationId: z.string().optional(), currentLocationName: z.string().optional(), limit: z.number().int().positive().max(20).default(5) }), input)),
    foundry_mark_known_to_players: async (input: unknown) => {
      const data = parse(z.object({ entryId: nonEmpty, source: z.string().default('mcp'), knownAt: z.string().optional() }), input);
      return repository.markKnownToPlayers(data.entryId, { source: data.source, knownAt: data.knownAt });
    }
  };
}
