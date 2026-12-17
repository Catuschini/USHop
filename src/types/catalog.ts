export type CategoryTabId =
  | 'tops-hoodies'
  | 'bottoms-denim'
  | 'outerwear'
  | 'footwear'
  | 'accessories'
  | 'furniture';

export type SourcePlatform = 'weidian' | 'taobao' | '1688' | 'other';

export type WorkspaceViewId =
  | 'best-sellers'
  | 'dictionary'
  | CategoryTabId;

export type DictionarySortMode = 'name' | 'brand';

export type TrendStatus = 'top-trending' | 'rising' | 'steady';

export interface ProductItem {
  id: string;
  name: string;
  rawTitle?: string;
  brand: string;
  category: CategoryTabId;
  platform: SourcePlatform;
  itemId?: string;
  usfansUrl: string;
  referenceUrl: string;
  qcUrl?: string;
  yupooUrl?: string;
  imageUrl: string;
  sourceSite?: string;
  price: number;
  rating: number;
  reviewsCount: number;
  monthlySales: number;
  trendStatus: TrendStatus;
  trendDeltaPct: number;
  notes: string;
  liveSourceUrl?: string;
  liveUpdatedAt?: string;
}

export interface CompactCatalogRow {
  id: string;
  n: string;
  b: string;
  c: CategoryTabId;
  p: SourcePlatform;
  itemId: string;
  u: string;
  r: string;
  qc?: string;
  y?: string;
  raw?: string;
  i: string;
  pr: number;
  rt: number;
  rv: number;
  ms: number;
  ts: TrendStatus;
  td: number;
  s?: string;
}

export interface CatalogDelta {
  added: ProductItem[];
  edited: Record<string, Partial<ProductItem>>;
  deletedIds: string[];
  replaced?: ProductItem[] | null;
}

export interface ParsedMarketplaceLink {
  platform: SourcePlatform;
  itemId: string;
  usfansUrl: string;
  rawUrl: string;
  qcUrl: string;
}

export interface BrandDecodeResult {
  identifiedBrand: string;
  cleanProductName: string;
  originalTitle: string;
  category: CategoryTabId;
  confidence: 'high' | 'medium' | 'low';
  visualClues: string;
  estimatedPriceUsd?: number;
  usfansUrl?: string;
  referenceUrl?: string;
  platform?: SourcePlatform;
  imageUrl?: string;
}

export interface CategoryMeta {
  id: CategoryTabId;
  label: string;
  sheetTitle: string;
  group: 'Clothing' | 'Home & Living';
  description: string;
}

export interface WebCitation {
  url: string;
  title?: string;
}

export interface LiveTrendResult {
  summary: string;
  items: Array<Omit<ProductItem, 'id'>>;
  sources: WebCitation[];
  generatedAt: string;
  modelUsed: string;
}

export interface ResearchStepSummary {
  type: 'thought' | 'search' | 'output';
  text: string;
}

export interface ResearchStatusResponse {
  interactionId: string;
  status: string;
  thoughts: string[];
  searchQueries: string[];
  reportMarkdown: string;
  sources: WebCitation[];
  suggestedProducts: Array<Omit<ProductItem, 'id'>>;
  error?: string;
}

export interface LinkedSpreadsheet {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetNames: string[];
  lastSyncedAt?: string;
}

export interface ProductValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export type SortField =
  | 'monthlySales'
  | 'price'
  | 'rating'
  | 'name'
  | 'trendDeltaPct';

export type SortDirection = 'asc' | 'desc';

export interface CatalogChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  matchedProducts?: ProductItem[];
  totalMatches?: number;
  notFoundQuery?: string;
  timestamp: string;
}

export interface SuggestionReviewRequest {
  name: string;
  link: string;
  category?: CategoryTabId | 'auto';
  price?: number;
  notes?: string;
  imageUrl?: string;
}

export interface SuggestionReviewResult {
  approved: boolean;
  duplicate?: boolean;
  reason: string;
  checks: {
    linkValid: boolean;
    appropriateItem: boolean;
    brandStandardMet: boolean;
    notDuplicate: boolean;
  };
  product?: ProductItem;
  existingProduct?: ProductItem;
}

