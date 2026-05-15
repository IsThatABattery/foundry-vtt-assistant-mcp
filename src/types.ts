export type FoundryType = 'journal' | 'actor' | 'item' | 'scene' | 'compendium';
export type EntryCategory = 'location' | 'npc' | 'quest' | 'chapter' | 'handout' | 'lore' | 'encounter' | 'item' | 'scene' | 'unknown';
export type Visibility = 'gm_secret' | 'player_known' | 'safe_handout';

export interface CampaignEntry {
  id: string;
  foundryType: FoundryType;
  foundryId: string;
  name: string;
  aliases: string[];
  category: EntryCategory;
  visibility: Visibility;
  summary: string;
  tags: string[];
  sourcePath?: string;
  updatedAt: string;
}

export type RelationKind = 'located_in' | 'connected_to' | 'contains' | 'npc_in_location' | 'quest_involves' | 'enemy_of' | 'ally_of' | 'clue_points_to' | 'chapter_contains' | 'scene_for_location';
export interface CampaignRelation {
  id: string;
  fromId: string;
  toId: string;
  relation: RelationKind;
  note?: string;
  confidence: number;
  source: string;
}

export interface PlayerKnowledge {
  entryId: string;
  knownAt: string;
  source: string;
}

export interface SessionLog {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  tags: string[];
}

export interface NextHook {
  entry: CampaignEntry;
  score: number;
  reasons: string[];
}
