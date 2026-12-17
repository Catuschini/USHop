import type {
  CatalogDelta,
  CategoryMeta,
  CategoryTabId,
  CompactCatalogRow,
  ParsedMarketplaceLink,
  ProductItem,
  ProductValidationResult,
  SortDirection,
  SortField,
  SourcePlatform,
  TrendStatus,
} from '../types/catalog.ts';

export const CATEGORY_TABS: CategoryMeta[] = [
  {
    id: 'tops-hoodies',
    label: 'Tops & Hoodies',
    sheetTitle: 'Tops & Hoodies',
    group: 'Clothing',
    description: 'Branded hoodies, graphic tees, knitwear, jerseys, and tracksuits.',
  },
  {
    id: 'bottoms-denim',
    label: 'Bottoms & Denim',
    sheetTitle: 'Bottoms & Denim',
    group: 'Clothing',
    description: 'Designer denim, carpenter pants, cargos, joggers, and shorts.',
  },
  {
    id: 'outerwear',
    label: 'Outerwear',
    sheetTitle: 'Outerwear',
    group: 'Clothing',
    description: 'The North Face, Moncler, Stone Island, Arc’teryx shells, and puffers.',
  },
  {
    id: 'footwear',
    label: 'Footwear',
    sheetTitle: 'Footwear',
    group: 'Clothing',
    description: 'Curated trendy shoes only: Jordan 4/1, Nike Dunk/Air Max/Vomero, Margiela GAT, New Balance 9060/2002R, ASICS, Balenciaga Track/3XL, Rick Owens, Adidas Samba.',
  },
  {
    id: 'accessories',
    label: 'Accessories',
    sheetTitle: 'Accessories',
    group: 'Clothing',
    description: 'Bags, backpacks, caps, belts, eyewear, watches, and jewelry.',
  },
  {
    id: 'furniture',
    label: 'Furniture',
    sheetTitle: 'Furniture',
    group: 'Home & Living',
    description: 'Tufted rugs, room carpets, collectible figures, lamps, blankets, and home decor.',
  },
];

export interface VerifiedYupooSeller {
  id: string;
  name: string;
  specialty: 'Shoes' | 'Clothing' | 'Shoes & Clothing';
  url: string;
  password?: string;
  highlights: string;
}

export const VERIFIED_YUPOO_SELLERS: VerifiedYupooSeller[] = [
  {
    id: 'WWTOP (wwfake100)',
    name: 'WWTOP (wwfake100)',
    specialty: 'Shoes',
    url: 'https://wwfake100.x.yupoo.com/categories/',
    highlights: 'GX Jordan 4/11, AF1, Air Max TN, Kobe, Margiela GAT, Rick Owens, Timberland',
  },
  {
    id: 'YOLO66',
    name: 'YOLO66',
    specialty: 'Shoes & Clothing',
    url: 'https://yolo66.x.yupoo.com/categories',
    highlights: 'ASICS Novablast/Nimbus, Dunk, Campus 00s, Samba, Arc’teryx Alpha SV / Beta AR',
  },
  {
    id: 'MVT-Shop01',
    name: 'MVT-Shop01',
    specialty: 'Shoes & Clothing',
    url: 'https://mvt-shop01.x.yupoo.com/categories/5005866',
    highlights: 'Maison Margiela GATs (20+ colorways), Balenciaga denim & hoodies, Acne Studios',
  },
  {
    id: 'TopPoloX',
    name: 'TopPoloX',
    specialty: 'Clothing',
    url: 'https://toppolox.x.yupoo.com/categories',
    highlights: '1:1 Ralph Lauren cable-knit quarter-zips, sweaters, polos & down jackets',
  },
  {
    id: 'HuskyReps',
    name: 'HuskyReps',
    specialty: 'Clothing',
    url: 'https://huskyreps.x.yupoo.com/categories',
    highlights: 'Nike Tech Fleece, 1996 Retro Nuptse, Stüssy, Ralph Lauren, Prada & Burberry puffers',
  },
  {
    id: 'Taurus (deateath)',
    name: 'Taurus (deateath)',
    specialty: 'Clothing',
    url: 'https://deateath.x.yupoo.com/categories',
    highlights: 'Chrome Hearts, Dior, Prada, Burberry, Stone Island, Balenciaga, Nike Nocta',
  },
  {
    id: 'AAAAJersey',
    name: 'AAAAJersey',
    specialty: 'Clothing',
    url: 'https://aaaajersey.x.yupoo.com/categories',
    password: 'aaaajersey',
    highlights: 'Retro & 2025/26 football jerseys (Yupoo password: aaaajersey)',
  },
];

export const SHEET_COLUMNS = [
  'Product',
  'Brand',
  'Category',
  'Platform',
  'Image URL',
  'USFANS Link',
  'Source Link',
  'QC Photos Link',
  'Seller Yupoo',
  'Price (USD)',
  'Rating',
  'Reviews',
  'Monthly Sales',
  'Trend Status',
  'Trend Delta %',
  'Notes',
] as const;

export function getCategoryMeta(id: CategoryTabId): CategoryMeta {
  return CATEGORY_TABS.find((c) => c.id === id) ?? CATEGORY_TABS[0];
}

export function formatPlatformLabel(platform: SourcePlatform): string {
  switch (platform) {
    case 'weidian':
      return 'Weidian';
    case 'taobao':
      return 'Taobao';
    case '1688':
      return '1688';
    default:
      return 'Direct';
  }
}

export function normalizePlatform(value: string): SourcePlatform {
  const lower = value.toLowerCase().trim();
  if (lower.includes('weidian') || lower === 'wd' || lower === '3') return 'weidian';
  if (lower.includes('taobao') || lower.includes('tmall') || lower === 'tb' || lower === '2') return 'taobao';
  if (lower.includes('1688') || lower === '1') return '1688';
  return 'other';
}

export function isSearchPlaceholderUrl(url: string): boolean {
  const lower = (url || '').toLowerCase();
  return lower.includes('/search?') || lower.includes('search?keyword=');
}

export function buildQcUrl(platform: SourcePlatform, itemId?: string): string {
  const cleanId = (itemId || '').replace(/^\D+/, '').trim();
  if (!/^\d{6,}$/.test(cleanId)) return '';
  const code = platform === '1688' ? '1688' : platform === 'taobao' ? 'TB' : 'WD';
  return `https://findqc.com/detail/${code}/${cleanId}`;
}

export function getProductQcUrl(item: Pick<ProductItem, 'qcUrl' | 'platform' | 'itemId' | 'usfansUrl' | 'referenceUrl'>): string {
  if (item.qcUrl && item.qcUrl.trim()) return item.qcUrl.trim();
  if (item.itemId) {
    const built = buildQcUrl(item.platform, item.itemId);
    if (built) return built;
  }
  const parsed = parseMarketplaceLink(item.usfansUrl) || parseMarketplaceLink(item.referenceUrl);
  if (parsed) return parsed.qcUrl;
  return 'https://findqc.com/';
}

/**
 * Parses any direct Weidian, Taobao, Tmall, 1688, or USFANS product URL
 * and returns the canonical direct USFANS product link (/product/{1|2|3}/{id}),
 * the direct raw marketplace link, and the FindQC warehouse QC photo lookup URL.
 */
export function parseMarketplaceLink(rawUrl: string): ParsedMarketplaceLink | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  // 1. Direct USFANS link: https://www.usfans.com/product/{1|2|3}/{itemId}
  const usfansMatch = trimmed.match(/usfans\.com\/product\/([123])\/(\d{6,})/i);
  if (usfansMatch) {
    const code = usfansMatch[1];
    const itemId = usfansMatch[2];
    const platform: SourcePlatform = code === '1' ? '1688' : code === '2' ? 'taobao' : 'weidian';
    const raw =
      platform === '1688'
        ? `https://detail.1688.com/offer/${itemId}.html`
        : platform === 'taobao'
          ? `https://item.taobao.com/item.htm?id=${itemId}`
          : `https://weidian.com/item.html?itemID=${itemId}`;
    return {
      platform,
      itemId,
      usfansUrl: `https://www.usfans.com/product/${code}/${itemId}`,
      rawUrl: raw,
      qcUrl: buildQcUrl(platform, itemId),
    };
  }

  // 2. Weidian link: https://weidian.com/item.html?itemID=7705353841
  const weidianMatch =
    trimmed.match(/weidian\.com\/.*?(?:itemID|itemId|id)=(\d{6,})/i) ||
    trimmed.match(/koudai\.com\/.*?itemID=(\d{6,})/i);
  if (weidianMatch) {
    const itemId = weidianMatch[1];
    return {
      platform: 'weidian',
      itemId,
      usfansUrl: `https://www.usfans.com/product/3/${itemId}`,
      rawUrl: `https://weidian.com/item.html?itemID=${itemId}`,
      qcUrl: buildQcUrl('weidian', itemId),
    };
  }

  // 3. Taobao / Tmall link: https://item.taobao.com/item.htm?id=730826205884
  const taobaoMatch = trimmed.match(/(?:taobao|tmall)\.com\/.*?[?&]id=(\d{6,})/i);
  if (taobaoMatch) {
    const itemId = taobaoMatch[1];
    return {
      platform: 'taobao',
      itemId,
      usfansUrl: `https://www.usfans.com/product/2/${itemId}`,
      rawUrl: `https://item.taobao.com/item.htm?id=${itemId}`,
      qcUrl: buildQcUrl('taobao', itemId),
    };
  }

  // 4. 1688 link: https://detail.1688.com/offer/988049364002.html
  const ali1688Match = trimmed.match(/1688\.com\/offer\/(\d{6,})\.html/i);
  if (ali1688Match) {
    const itemId = ali1688Match[1];
    return {
      platform: '1688',
      itemId,
      usfansUrl: `https://www.usfans.com/product/1/${itemId}`,
      rawUrl: `https://detail.1688.com/offer/${itemId}.html`,
      qcUrl: buildQcUrl('1688', itemId),
    };
  }

  return null;
}

export function hydrateCompactCatalog(rows: CompactCatalogRow[]): ProductItem[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.n,
    rawTitle: row.raw,
    brand: row.b,
    category: row.c,
    platform: row.p,
    itemId: row.itemId,
    usfansUrl: row.u,
    referenceUrl: row.r,
    qcUrl: row.qc || buildQcUrl(row.p, row.itemId),
    yupooUrl: row.y,
    imageUrl: row.i,
    sourceSite: row.s || 'usfansfashion.com',
    price: row.pr,
    rating: row.rt,
    reviewsCount: row.rv,
    monthlySales: row.ms,
    trendStatus: row.ts,
    trendDeltaPct: row.td,
    notes: row.y
      ? `Verified Yupoo QC seller (${row.s}) · ${formatPlatformLabel(row.p)} #${row.itemId}`
      : `${formatPlatformLabel(row.p)} #${row.itemId} · via ${row.s || 'usfansfashion.com'}`,
  }));
}

export function applyCatalogDelta(base: ProductItem[], delta: CatalogDelta): ProductItem[] {
  if (delta.replaced && Array.isArray(delta.replaced) && delta.replaced.length > 0) {
    return delta.replaced;
  }

  const deletedSet = new Set(delta.deletedIds ?? []);
  const editedMap = delta.edited ?? {};
  const addedList = delta.added ?? [];

  const mergedBase = base
    .filter((item) => !deletedSet.has(item.id))
    .map((item) => (editedMap[item.id] ? { ...item, ...editedMap[item.id] } : item));

  const seenIds = new Set(mergedBase.map((item) => item.id));
  const uniqueAdded = addedList
    .filter((item) => !deletedSet.has(item.id) && !seenIds.has(item.id))
    .map((item) => (editedMap[item.id] ? { ...item, ...editedMap[item.id] } : item));

  return [...uniqueAdded, ...mergedBase];
}

export function normalizeCategoryFromLabel(label: string): CategoryTabId {
  const lower = label.toLowerCase().trim();
  if (
    lower.includes('furn') ||
    lower.includes('carpet') ||
    lower.includes('rug') ||
    lower.includes('chair') ||
    lower.includes('lamp') ||
    lower.includes('table') ||
    lower.includes('decor') ||
    lower.includes('kaws') ||
    lower.includes('pillow') ||
    lower.includes('blanket')
  ) {
    return 'furniture';
  }
  if (
    lower.includes('foot') ||
    lower.includes('shoe') ||
    lower.includes('sneak') ||
    lower.includes('boot') ||
    lower.includes('jordan') ||
    lower.includes('dunk') ||
    lower.includes('yeezy')
  ) {
    return 'footwear';
  }
  if (
    lower.includes('outer') ||
    lower.includes('jacket') ||
    lower.includes('coat') ||
    lower.includes('puffer') ||
    lower.includes('parka') ||
    lower.includes('nuptse') ||
    lower.includes('vest')
  ) {
    return 'outerwear';
  }
  if (
    lower.includes('bottom') ||
    lower.includes('denim') ||
    lower.includes('pant') ||
    lower.includes('jean') ||
    lower.includes('cargo') ||
    lower.includes('short')
  ) {
    return 'bottoms-denim';
  }
  if (
    lower.includes('access') ||
    lower.includes('bag') ||
    lower.includes('belt') ||
    lower.includes('cap') ||
    lower.includes('hat') ||
    lower.includes('beanie') ||
    lower.includes('glass') ||
    lower.includes('watch') ||
    lower.includes('wallet')
  ) {
    return 'accessories';
  }
  return 'tops-hoodies';
}

export function normalizeTrendStatus(value: string): TrendStatus {
  const lower = value.toLowerCase().trim();
  if (lower.includes('top') || lower.includes('hot') || lower.includes('viral')) {
    return 'top-trending';
  }
  if (lower.includes('ris') || lower.includes('up') || lower.includes('grow')) {
    return 'rising';
  }
  return 'steady';
}

export function formatTrendLabel(status: TrendStatus): string {
  switch (status) {
    case 'top-trending':
      return 'Top Trending';
    case 'rising':
      return 'Rising';
    default:
      return 'Steady';
  }
}

export function isValidHttpUrl(value: string): boolean {
  if (!value || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateProductDraft(draft: {
  name: string;
  brand: string;
  usfansUrl: string;
  referenceUrl: string;
  imageUrl?: string;
  price: number;
  rating: number;
  monthlySales: number;
}): ProductValidationResult {
  const errors: Record<string, string> = {};

  if (!draft.name || !draft.name.trim()) {
    errors.name = 'Product name is required.';
  }
  if (!draft.brand || !draft.brand.trim()) {
    errors.brand = 'Brand or maker is required.';
  }
  if (!isValidHttpUrl(draft.usfansUrl)) {
    errors.usfansUrl = 'Enter a valid direct http(s) USFANS product URL.';
  } else if (isSearchPlaceholderUrl(draft.usfansUrl)) {
    errors.usfansUrl = 'Paste a direct product link (e.g. usfans.com/product/3/...), not a search page URL.';
  }
  if (draft.referenceUrl && draft.referenceUrl.trim() && !isValidHttpUrl(draft.referenceUrl)) {
    errors.referenceUrl = 'Enter a valid http(s) Weidian/Taobao/1688 link or leave blank.';
  }
  if (
    draft.imageUrl &&
    draft.imageUrl.trim() &&
    !draft.imageUrl.trim().startsWith('/api/img-proxy?') &&
    !draft.imageUrl.trim().startsWith('./') &&
    !isValidHttpUrl(draft.imageUrl)
  ) {
    errors.imageUrl = 'Enter a valid http(s) product image URL or leave blank.';
  }
  if (!Number.isFinite(draft.price) || draft.price <= 0) {
    errors.price = 'Price must be greater than $0.';
  }
  if (!Number.isFinite(draft.rating) || draft.rating < 0 || draft.rating > 5) {
    errors.rating = 'Rating must be between 0.0 and 5.0.';
  }
  if (!Number.isFinite(draft.monthlySales) || draft.monthlySales < 0) {
    errors.monthlySales = 'Monthly sales must be 0 or greater.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function filterAndSortProducts(
  products: ProductItem[],
  options: {
    category?: CategoryTabId;
    searchQuery?: string;
    trendingOnly?: boolean;
    yupooOnly?: boolean;
    platform?: SourcePlatform | 'all';
    brand?: string;
    seller?: string;
    minRating?: number;
    sortField: SortField;
    sortDirection: SortDirection;
  }
): ProductItem[] {
  const query = (options.searchQuery ?? '').toLowerCase().trim();
  const brandFilter = (options.brand ?? '').toLowerCase().trim();
  const sellerFilter = (options.seller ?? '').toLowerCase().trim();

  const filtered = products.filter((item) => {
    if (options.category && item.category !== options.category) {
      return false;
    }
    if (options.trendingOnly && item.trendStatus !== 'top-trending') {
      return false;
    }
    if (options.yupooOnly && !item.yupooUrl) {
      return false;
    }
    if (options.platform && options.platform !== 'all' && item.platform !== options.platform) {
      return false;
    }
    if (brandFilter && brandFilter !== 'all' && item.brand.toLowerCase() !== brandFilter) {
      return false;
    }
    if (sellerFilter && sellerFilter !== 'all' && (item.sourceSite || '').toLowerCase() !== sellerFilter) {
      return false;
    }
    if (typeof options.minRating === 'number' && options.minRating > 0 && item.rating < options.minRating) {
      return false;
    }
    if (query) {
      const haystack = `${item.name} ${item.rawTitle ?? ''} ${item.brand} ${item.sourceSite ?? ''} ${item.platform} ${item.itemId ?? ''} ${item.notes} ${item.usfansUrl} ${item.referenceUrl} ${item.qcUrl ?? ''} ${item.yupooUrl ?? ''}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  const factor = options.sortDirection === 'asc' ? 1 : -1;

  return [...filtered].sort((a, b) => {
    if (options.sortField === 'name') {
      return a.name.localeCompare(b.name) * factor;
    }
    const diff = a[options.sortField] - b[options.sortField];
    if (diff !== 0) return diff * factor;
    return a.name.localeCompare(b.name);
  });
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: number
): {
  slice: T[];
  page: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
} {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * safeSize;
  const endIndex = Math.min(items.length, startIndex + safeSize);
  return {
    slice: items.slice(startIndex, endIndex),
    page: safePage,
    totalPages,
    startIndex,
    endIndex,
  };
}

export function getTopBrands(
  products: ProductItem[],
  limit = 40
): Array<{ brand: string; count: number }> {
  const counts = new Map<string, number>();
  for (const p of products) {
    if (!p.brand || p.brand === 'Curated Brand' || p.brand === 'Curated Find') continue;
    counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([brand, count]) => ({ brand, count }))
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.brand.localeCompare(b.brand)))
    .slice(0, limit);
}

export function computeBestSellers(products: ProductItem[], limit = 15): ProductItem[] {
  return [...products]
    .sort((a, b) => {
      if (b.monthlySales !== a.monthlySales) return b.monthlySales - a.monthlySales;
      return b.rating - a.rating;
    })
    .slice(0, limit);
}

export function computeTopTrending(products: ProductItem[], limit = 6): ProductItem[] {
  const rankOrder: Record<TrendStatus, number> = {
    'top-trending': 3,
    rising: 2,
    steady: 1,
  };
  return [...products]
    .filter((p) => p.trendStatus === 'top-trending' || p.trendStatus === 'rising')
    .sort((a, b) => {
      const statusDiff = rankOrder[b.trendStatus] - rankOrder[a.trendStatus];
      if (statusDiff !== 0) return statusDiff;
      if (b.trendDeltaPct !== a.trendDeltaPct) return b.trendDeltaPct - a.trendDeltaPct;
      return b.monthlySales - a.monthlySales;
    })
    .slice(0, limit);
}

export interface CatalogKpis {
  totalProducts: number;
  uniqueBrands: number;
  avgRating: number;
  avgPrice: number;
  totalMonthlySales: number;
  estimatedMonthlyVolumeUsd: number;
  topTrendingCount: number;
  furnitureCount: number;
  platformCounts: Record<SourcePlatform, number>;
}

export function computeCatalogKpis(products: ProductItem[]): CatalogKpis {
  const platformCounts: Record<SourcePlatform, number> = {
    weidian: 0,
    taobao: 0,
    '1688': 0,
    other: 0,
  };

  if (products.length === 0) {
    return {
      totalProducts: 0,
      uniqueBrands: 0,
      avgRating: 0,
      avgPrice: 0,
      totalMonthlySales: 0,
      estimatedMonthlyVolumeUsd: 0,
      topTrendingCount: 0,
      furnitureCount: 0,
      platformCounts,
    };
  }

  let ratingSum = 0;
  let priceSum = 0;
  let totalMonthlySales = 0;
  let estimatedMonthlyVolumeUsd = 0;
  let topTrendingCount = 0;
  let furnitureCount = 0;
  const brandSet = new Set<string>();

  for (const item of products) {
    ratingSum += item.rating;
    priceSum += item.price;
    totalMonthlySales += item.monthlySales;
    estimatedMonthlyVolumeUsd += item.price * item.monthlySales;
    if (item.trendStatus === 'top-trending') topTrendingCount += 1;
    if (item.category === 'furniture') furnitureCount += 1;
    if (item.brand) brandSet.add(item.brand.toLowerCase());
    platformCounts[item.platform ?? 'other'] += 1;
  }

  return {
    totalProducts: products.length,
    uniqueBrands: brandSet.size,
    avgRating: Number((ratingSum / products.length).toFixed(2)),
    avgPrice: Number((priceSum / products.length).toFixed(2)),
    totalMonthlySales,
    estimatedMonthlyVolumeUsd: Math.round(estimatedMonthlyVolumeUsd),
    topTrendingCount,
    furnitureCount,
    platformCounts,
  };
}

export function productToSheetRow(item: ProductItem): Array<string | number> {
  return [
    item.name,
    item.brand,
    getCategoryMeta(item.category).sheetTitle,
    formatPlatformLabel(item.platform),
    item.imageUrl || '',
    item.usfansUrl,
    item.referenceUrl,
    getProductQcUrl(item),
    item.yupooUrl || '',
    Number(item.price.toFixed(2)),
    Number(item.rating.toFixed(1)),
    item.reviewsCount,
    item.monthlySales,
    formatTrendLabel(item.trendStatus),
    `${item.trendDeltaPct >= 0 ? '+' : ''}${item.trendDeltaPct}%`,
    item.notes,
  ];
}

export function productsToSheetValues(items: ProductItem[]): Array<Array<string | number>> {
  return [[...SHEET_COLUMNS], ...items.map(productToSheetRow)];
}

export function parseSheetRowsToProducts(
  rows: string[][],
  fallbackCategory: CategoryTabId
): ProductItem[] {
  if (!rows || rows.length < 2) return [];

  const header = rows[0].map((h) => String(h ?? '').toLowerCase().trim());
  const findCol = (keywords: string[], fallbackIdx: number): number => {
    const idx = header.findIndex((h) => keywords.some((k) => h.includes(k)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  const nameIdx = findCol(['product', 'name', 'title', 'item'], 0);
  const brandIdx = findCol(['brand', 'maker', 'store', 'seller'], 1);
  const catIdx = findCol(['category', 'tab', 'type'], 2);
  const platIdx = findCol(['platform', 'market'], -1);
  const imgIdx = findCol(['image', 'photo', 'pic', 'thumb'], -1);
  const usfansIdx = findCol(['usfans', 'primary link', 'product link'], 3);
  const refIdx = findCol(['source link', 'reference', 'weidian', 'taobao', '1688'], 4);
  const qcIdx = findCol(['qc photo', 'qc link', 'findqc', 'quality check'], -1);
  const yupooIdx = findCol(['yupoo', 'seller album'], -1);
  const priceIdx = findCol(['price', 'usd', 'cost'], 5);
  const ratingIdx = findCol(['rating', 'stars', 'score'], 6);
  const reviewsIdx = findCol(['review'], 7);
  const salesIdx = findCol(['sales', 'sold', 'orders', 'volume'], 8);
  const trendIdx = findCol(['trend status', 'trend', 'status'], 9);
  const deltaIdx = findCol(['delta', 'growth', '%'], 10);
  const notesIdx = findCol(['note', 'comment', 'desc'], 11);

  const parsed: ProductItem[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => !String(cell ?? '').trim())) continue;

    const name = String(row[nameIdx] ?? '').trim();
    if (!name) continue;

    const rawPrice = String(row[priceIdx] ?? '0').replace(/[^0-9.]/g, '');
    const rawRating = String(row[ratingIdx] ?? '4.5').replace(/[^0-9.]/g, '');
    const rawReviews = String(row[reviewsIdx] ?? '0').replace(/[^0-9]/g, '');
    const rawSales = String(row[salesIdx] ?? '0').replace(/[^0-9]/g, '');
    const rawDelta = String(row[deltaIdx] ?? '0').replace(/[^0-9.-]/g, '');

    const catRaw = String(row[catIdx] ?? '').trim();
    const category = catRaw ? normalizeCategoryFromLabel(catRaw) : fallbackCategory;

    const rawUsfans = String(row[usfansIdx] ?? '').trim();
    const rawRef = String(row[refIdx] ?? '').trim();
    const rawQc = qcIdx >= 0 ? String(row[qcIdx] ?? '').trim() : '';
    const rawYupoo = yupooIdx >= 0 ? String(row[yupooIdx] ?? '').trim() : '';
    const linkInfo = parseMarketplaceLink(rawUsfans) || parseMarketplaceLink(rawRef);

    const platform =
      platIdx >= 0 && row[platIdx]
        ? normalizePlatform(String(row[platIdx]))
        : linkInfo?.platform ?? 'weidian';

    const price = Math.max(0, Number.parseFloat(rawPrice) || 0);
    const rating = Math.min(5, Math.max(0, Number.parseFloat(rawRating) || 4.5));
    const reviewsCount = Math.max(0, Number.parseInt(rawReviews, 10) || 0);
    const monthlySales = Math.max(0, Number.parseInt(rawSales, 10) || 0);
    const trendDeltaPct = Number.isFinite(Number.parseFloat(rawDelta))
      ? Math.round(Number.parseFloat(rawDelta))
      : 0;

    parsed.push({
      id: `sheet-${fallbackCategory}-${i}-${name.slice(0, 12).toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      name,
      brand: String(row[brandIdx] ?? 'USFANS Find').trim() || 'USFANS Find',
      category,
      platform,
      itemId: linkInfo?.itemId,
      imageUrl: imgIdx >= 0 ? String(row[imgIdx] ?? '').trim() : '',
      usfansUrl: linkInfo?.usfansUrl || rawUsfans || 'https://www.usfans.com/',
      referenceUrl: linkInfo?.rawUrl || rawRef,
      qcUrl: rawQc || linkInfo?.qcUrl || buildQcUrl(platform, linkInfo?.itemId),
      yupooUrl: rawYupoo || undefined,
      price,
      rating,
      reviewsCount,
      monthlySales,
      trendStatus: normalizeTrendStatus(String(row[trendIdx] ?? 'steady')),
      trendDeltaPct,
      notes: String(row[notesIdx] ?? '').trim(),
    });
  }

  return parsed;
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(items: ProductItem[]): string {
  const rows = productsToSheetValues(items);
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function extractSpreadsheetIdFromInput(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function extractJsonFromModelOutput<T>(rawText: string): T | null {
  if (!rawText) return null;

  const fenced = rawText.match(/```json\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : rawText.match(/([\{\[][\s\S]*[\}\]])/)?.[1];
  if (!candidate) return null;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    try {
      const cleaned = candidate.replace(/,\s*([}\]])/g, '$1');
      return JSON.parse(cleaned) as T;
    } catch {
      return null;
    }
  }
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatShortUrl(url: string): string {
  if (!url) return '—';
  try {
    const u = new URL(url);
    const path = u.pathname === '/' ? '' : u.pathname;
    const compact = `${u.hostname.replace(/^www\./, '')}${path}${u.search ? u.search : ''}`;
    return compact.length > 36 ? `${compact.slice(0, 33)}...` : compact;
  } catch {
    return url.length > 36 ? `${url.slice(0, 33)}...` : url;
  }
}

export const ALPHABET_LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '#',
] as const;

export function getAlphabetBucket(text: string): string {
  const normalized = (text || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  const match = normalized.match(/[A-Z]/);
  if (match && normalized.indexOf(match[0]) === 0) {
    return match[0];
  }
  const firstChar = normalized[0] ?? '';
  if (firstChar >= 'A' && firstChar <= 'Z') return firstChar;
  return '#';
}

export interface DictionaryResult {
  items: ProductItem[];
  letterCounts: Record<string, number>;
  totalMatchingBeforeLetter: number;
}

export function buildAlphabeticalDictionary(
  products: ProductItem[],
  options: {
    mode: 'name' | 'brand';
    letter?: string;
    category?: CategoryTabId | 'all';
    searchQuery?: string;
    direction?: 'asc' | 'desc';
  }
): DictionaryResult {
  const query = (options.searchQuery ?? '').toLowerCase().trim();
  const tokens = query
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  const preFiltered = products.filter((item) => {
    if (options.category && options.category !== 'all' && item.category !== options.category) {
      return false;
    }
    if (tokens.length > 0) {
      const hay = `${item.name} ${item.brand} ${item.sourceSite ?? ''} ${item.platform} ${item.itemId ?? ''}`.toLowerCase();
      if (!tokens.every((t) => hay.includes(t))) {
        return false;
      }
    }
    return true;
  });

  const keyFor = (item: ProductItem) =>
    options.mode === 'brand' ? `${item.brand} ${item.name}` : item.name;

  const letterCounts: Record<string, number> = {};
  for (const letter of ALPHABET_LETTERS) {
    letterCounts[letter] = 0;
  }
  for (const item of preFiltered) {
    const bucket = getAlphabetBucket(options.mode === 'brand' ? item.brand : item.name);
    letterCounts[bucket] = (letterCounts[bucket] ?? 0) + 1;
  }

  const letterFiltered =
    options.letter && options.letter !== 'ALL'
      ? preFiltered.filter(
          (item) => getAlphabetBucket(options.mode === 'brand' ? item.brand : item.name) === options.letter
        )
      : preFiltered;

  const factor = options.direction === 'desc' ? -1 : 1;
  const sorted = [...letterFiltered].sort((a, b) => {
    const primary = keyFor(a).localeCompare(keyFor(b), 'en', { sensitivity: 'base' }) * factor;
    if (primary !== 0) return primary;
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  });

  return {
    items: sorted,
    letterCounts,
    totalMatchingBeforeLetter: preFiltered.length,
  };
}

const SEARCH_STOP_WORDS = new Set([
  'do', 'you', 'have', 'any', 'is', 'there', 'are', 'in', 'the', 'catalog', 'spreadsheet',
  'sheet', 'usfans', 'for', 'me', 'can', 'find', 'show', 'some', 'with', 'under', 'below',
  'over', 'above', 'cheap', 'best', 'good', 'looking', 'want', 'need', 'got', 'sell',
  'carry', 'available', 'stock', 'please', 'pls', 'hey', 'hi', 'hello', 'what', 'about',
  'items', 'products', 'clothes', 'clothing', 'link', 'links', 'price', 'dollar', 'dollars',
  'usd', 'less', 'than', 'more',
]);

export function searchCatalogProducts(
  products: ProductItem[],
  rawQuery: string,
  options?: {
    category?: CategoryTabId | 'all';
    maxPrice?: number;
    limit?: number;
  }
): { matches: ProductItem[]; totalMatches: number; extractedMaxPrice?: number } {
  const cleaned = (rawQuery || '').trim();
  if (!cleaned) {
    return { matches: [], totalMatches: 0 };
  }

  const lower = cleaned.toLowerCase();
  const priceMatch = lower.match(/(?:under|below|less than|<|<=)\s*\$?\s*(\d+(?:\.\d+)?)/);
  const extractedMaxPrice =
    options?.maxPrice ?? (priceMatch ? Number.parseFloat(priceMatch[1]) : undefined);

  const normalized = lower
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');

  const rawTokens = normalized.split(/\s+/).filter((w) => w.length >= 2);
  const meaningfulTokens = rawTokens.filter((w) => !SEARCH_STOP_WORDS.has(w) && !/^\d+$/.test(w));
  const numericTokens = rawTokens.filter((w) => /^\d+$/.test(w));
  const activeTokens =
    meaningfulTokens.length > 0
      ? [...meaningfulTokens, ...numericTokens.filter((n) => Number(n) !== extractedMaxPrice)]
      : rawTokens;

  if (activeTokens.length === 0) {
    return { matches: [], totalMatches: 0, extractedMaxPrice };
  }

  const scored: Array<{ item: ProductItem; score: number }> = [];

  for (const item of products) {
    if (options?.category && options.category !== 'all' && item.category !== options.category) {
      continue;
    }
    if (typeof extractedMaxPrice === 'number' && Number.isFinite(extractedMaxPrice) && item.price > extractedMaxPrice) {
      continue;
    }

    const nameNorm = item.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const brandNorm = item.brand.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const catNorm = getCategoryMeta(item.category).label.toLowerCase();
    const sellerNorm = (item.sourceSite || '').toLowerCase();
    const rawNorm = (item.rawTitle || '').toLowerCase();
    const idNorm = (item.itemId || '').toLowerCase();
    const fullHay = `${brandNorm} ${nameNorm} ${catNorm} ${sellerNorm} ${rawNorm} ${item.platform} ${idNorm}`;

    let score = 0;
    let matchedCount = 0;

    if (fullHay.includes(normalized.trim()) && normalized.trim().length >= 3) {
      score += 20;
    }

    for (const tok of activeTokens) {
      if (brandNorm === tok) {
        score += 12;
        matchedCount += 1;
      } else if (brandNorm.includes(tok)) {
        score += 8;
        matchedCount += 1;
      } else if (nameNorm.includes(tok)) {
        score += 6;
        matchedCount += 1;
      } else if (idNorm === tok || (tok.length >= 6 && idNorm.includes(tok))) {
        score += 15;
        matchedCount += 1;
      } else if (sellerNorm.includes(tok) || catNorm.includes(tok) || rawNorm.includes(tok)) {
        score += 3;
        matchedCount += 1;
      }
    }

    // Require all active tokens to match for crisp precision when <= 3 tokens; allow >= 65% for longer queries
    const requiredMatches =
      activeTokens.length <= 2
        ? activeTokens.length
        : Math.max(2, Math.ceil(activeTokens.length * 0.65));

    if (matchedCount >= requiredMatches && score > 0) {
      if (item.yupooUrl) score += 1.5;
      score += Math.min(2, item.monthlySales / 2000);
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.item.monthlySales - a.item.monthlySales;
  });

  const limit = options?.limit ?? 60;
  return {
    matches: scored.slice(0, limit).map((s) => s.item),
    totalMatches: scored.length,
    extractedMaxPrice,
  };
}

export interface SuggestionPreCheck {
  ok: boolean;
  linkValid: boolean;
  appropriateItem: boolean;
  brandStandardMet: boolean;
  reason?: string;
  parsedLink: ParsedMarketplaceLink | null;
  isYupooAlbum: boolean;
  isWeidianShortlink: boolean;
}

const BANNED_FAST_FASHION_RE = /\b(zara|shein|primark|temu|h&m|pull\s*&\s*bear|bershka|stradivarius|forever\s*21)\b/i;
const BANNED_NON_TRENDY_SHOE_RE = /\b(loro\s*piana|brunello\s*cucinelli|ferragamo|bally|hugo\s*boss)\b.*\b(shoe|loafer|moccasin|heel|pump|oxford|derby|slipper|sandal|boot)\b|\b(dress\s*shoe|penny\s*loafer|stiletto|formal\s*oxford)\b/i;
const BANNED_INAPPROPRIATE_RE = /\b(weapon|gun|knife|drug|cocaine|weed|nsfw|porn|xxx|scam|phishing|casino|gambling|crypto\s*airdrop|viagra|malware)\b/i;

export function preValidateSuggestionInput(input: {
  name: string;
  link: string;
  notes?: string;
}): SuggestionPreCheck {
  const name = (input.name || '').trim();
  const link = (input.link || '').trim();
  const notes = (input.notes || '').trim();
  const combinedText = `${name} ${notes}`;

  if (!name || name.length < 3) {
    return {
      ok: false,
      linkValid: false,
      appropriateItem: false,
      brandStandardMet: false,
      reason: 'Please enter a descriptive clothing or item name (at least 3 characters).',
      parsedLink: null,
      isYupooAlbum: false,
      isWeidianShortlink: false,
    };
  }

  if (!isValidHttpUrl(link)) {
    return {
      ok: false,
      linkValid: false,
      appropriateItem: true,
      brandStandardMet: true,
      reason: 'Invalid URL. Paste a full https:// link from USFANS, Weidian, Taobao, 1688, or Yupoo.',
      parsedLink: null,
      isYupooAlbum: false,
      isWeidianShortlink: false,
    };
  }

  if (isSearchPlaceholderUrl(link)) {
    return {
      ok: false,
      linkValid: false,
      appropriateItem: true,
      brandStandardMet: true,
      reason: 'Search-bar links are not allowed. Please paste a direct product link (e.g., weidian.com/item.html?itemID=..., item.taobao.com/item.htm?id=..., detail.1688.com/offer/..., or usfans.com/product/...).',
      parsedLink: null,
      isYupooAlbum: false,
      isWeidianShortlink: false,
    };
  }

  const parsedLink = parseMarketplaceLink(link);
  let hostname = '';
  let pathname = '';
  try {
    const u = new URL(link);
    hostname = u.hostname.toLowerCase();
    pathname = u.pathname.toLowerCase();
  } catch {
    hostname = '';
  }

  const isYupooAlbum = hostname.endsWith('.yupoo.com') && /\/albums\/\d+/.test(pathname);
  const isWeidianShortlink = hostname === 'k.youshop10.com' && pathname.length > 3;

  if (!parsedLink && !isYupooAlbum && !isWeidianShortlink) {
    return {
      ok: false,
      linkValid: false,
      appropriateItem: true,
      brandStandardMet: true,
      reason: 'Unsupported product URL. Use a direct product link from USFANS (/product/1|2|3/ID), Weidian, Taobao, Tmall, 1688, k.youshop10.com, or a Yupoo album (/albums/ID).',
      parsedLink: null,
      isYupooAlbum: false,
      isWeidianShortlink: false,
    };
  }

  if (BANNED_INAPPROPRIATE_RE.test(combinedText)) {
    return {
      ok: false,
      linkValid: true,
      appropriateItem: false,
      brandStandardMet: false,
      reason: 'This submission contains inappropriate or non-fashion content and cannot be added to the catalog.',
      parsedLink,
      isYupooAlbum,
      isWeidianShortlink,
    };
  }

  if (BANNED_FAST_FASHION_RE.test(combinedText)) {
    return {
      ok: false,
      linkValid: true,
      appropriateItem: true,
      brandStandardMet: false,
      reason: 'Fast-fashion brands like Zara, Shein, or H&M are excluded. Please suggest luxury, designer, or streetwear items (e.g., Ralph Lauren, Stüssy, Nike, Maison Margiela, Jordan, Stone Island, Moncler).',
      parsedLink,
      isYupooAlbum,
      isWeidianShortlink,
    };
  }

  if (BANNED_NON_TRENDY_SHOE_RE.test(combinedText)) {
    return {
      ok: false,
      linkValid: true,
      appropriateItem: true,
      brandStandardMet: false,
      reason: 'Non-trendy formal dress shoes and loafers are excluded from Footwear. Only hype/trendy sneakers and boots are accepted.',
      parsedLink,
      isYupooAlbum,
      isWeidianShortlink,
    };
  }

  return {
    ok: true,
    linkValid: true,
    appropriateItem: true,
    brandStandardMet: true,
    parsedLink,
    isYupooAlbum,
    isWeidianShortlink,
  };
}

