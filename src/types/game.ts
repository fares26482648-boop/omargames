export type GameCategory =
  | 'racing'
  | 'action'
  | 'adventure'
  | 'arcade'
  | 'puzzle'
  | 'sports'
  | 'shooting'
  | 'casual';

export type Language = 'ar' | 'en';

export interface GameItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: GameCategory;
  genre: string;
  tags: string[];
  coverImage: string;
  thumbnailImage: string;
  embedUrl: string;
  sourceUrl: string;
  embedAllowed: boolean;
  dataSource: string;
  isPopular: boolean;
  isGta?: boolean;
  isRealistic?: boolean;
  isPlayStation?: boolean;
  platform?: 'PS1' | 'PS2' | 'PSP' | 'PC' | 'Console';
  externalOnly?: boolean;
  edition?: string;
  embedNoteAr?: string;
  embedNoteEn?: string;
  restrictReasonAr?: string;
  restrictReasonEn?: string;
  lastVerifiedAt: string;
}

export interface GamesCatalogResponse {
  source: string;
  updatedAt: string;
  totalGames: number;
  games: GameItem[];
}

export interface SyncLibraryResponse {
  ok: boolean;
  message: string;
  addedCount: number;
  checkedCount: number;
  updatedAt: string;
  totalGames: number;
  games?: GameItem[];
}
