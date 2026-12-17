import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { CategoryTabId, ProductItem } from '../types/catalog';
import {
  CATEGORY_TABS,
  formatCurrency,
  formatPlatformLabel,
  formatShortUrl,
  getCategoryMeta,
  getProductQcUrl,
  paginateItems,
  searchCatalogProducts,
} from '../utils/catalog';
import { ProductThumbnail } from './ProductThumbnail';

interface GlobalSearchResultsViewProps {
  query: string;
  products: ProductItem[];
  onClearSearch: () => void;
  onSelectCategoryTab: (tabId: CategoryTabId) => void;
  onAskAiAboutQuery: (query: string) => void;
  onSuggestItem: (prefillName: string) => void;
}

type SearchSortOption = 'relevance' | 'name-asc' | 'price-asc' | 'price-desc' | 'sales-desc';

const PAGE_SIZE = 50;

export const GlobalSearchResultsView: React.FC<GlobalSearchResultsViewProps> = ({
  query,
  products,
  onClearSearch,
  onSelectCategoryTab,
  onAskAiAboutQuery,
  onSuggestItem,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<CategoryTabId | 'all'>('all');
  const [sortBy, setSortBy] = useState<SearchSortOption>('relevance');
  const [page, setPage] = useState(1);

  const rawSearch = useMemo(
    () => searchCatalogProducts(products, query, { limit: 6000 }),
    [products, query]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryTabId, number> = {
      'tops-hoodies': 0,
      'bottoms-denim': 0,
      outerwear: 0,
      footwear: 0,
      accessories: 0,
      furniture: 0,
    };
    for (const item of rawSearch.matches) {
      counts[item.category] += 1;
    }
    return counts;
  }, [rawSearch.matches]);

  const filteredAndSorted = useMemo(() => {
    const base =
      categoryFilter === 'all'
        ? rawSearch.matches
        : rawSearch.matches.filter((item) => item.category === categoryFilter);

    if (sortBy === 'relevance') return base;
    return [...base].sort((a, b) => {
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      return b.monthlySales - a.monthlySales;
    });
  }, [rawSearch.matches, categoryFilter, sortBy]);

  const paginated = useMemo(
    () => paginateItems(filteredAndSorted, page, PAGE_SIZE),
    [filteredAndSorted, page]
  );

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Search className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-950 truncate">
                Search results for “{query}”
              </h2>
              <p className="text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {filteredAndSorted.length.toLocaleString()}
                </span>{' '}
                matching {filteredAndSorted.length === 1 ? 'item' : 'items'} across all categories
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Sort search results"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SearchSortOption);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-teal-600"
            >
              <option value="relevance">Best Match</option>
              <option value="name-asc">Alphabetical (A–Z)</option>
              <option value="sales-desc">Best Selling</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>

            <button
              type="button"
              onClick={onClearSearch}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Search</span>
            </button>
          </div>
        </div>

        {/* Category breakdown tabs */}
        {rawSearch.matches.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              All ({rawSearch.matches.length.toLocaleString()})
            </button>
            {CATEGORY_TABS.filter((tab) => categoryCounts[tab.id] > 0).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(tab.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
                  categoryFilter === tab.id
                    ? 'bg-teal-700 text-white border-teal-700 font-semibold'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label} ({categoryCounts[tab.id].toLocaleString()})
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredAndSorted.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <p className="font-display text-base font-semibold text-slate-900">
              No products found for “{query}”
            </p>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Ask our AI Assistant to double-check alternatives, or submit a direct link to suggest adding this clothing piece to the public spreadsheet.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onAskAiAboutQuery(`Do you have ${query}?`)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                <MessageSquare className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                <span>Ask AI Assistant</span>
              </button>
              <button
                type="button"
                onClick={() => onSuggestItem(query)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Suggest “{query}”</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table
                data-testid="global-search-table"
                className="w-full text-left border-collapse min-w-[900px]"
              >
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th scope="col" className="py-2.5 pl-4 pr-2 w-14 text-center">
                      Photo
                    </th>
                    <th scope="col" className="py-2.5 px-2.5">
                      Brand &amp; Product
                    </th>
                    <th scope="col" className="py-2.5 px-2.5">
                      USFANS Product Link
                    </th>
                    <th scope="col" className="py-2.5 px-2.5">
                      Weidian / 1688 / Taobao
                    </th>
                    <th scope="col" className="py-2.5 px-2.5">
                      QC Photos
                    </th>
                    <th scope="col" className="py-2.5 px-2.5 text-right">
                      Price
                    </th>
                    <th scope="col" className="py-2.5 pl-2.5 pr-4 text-right">
                      Rating
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {paginated.slice.map((item) => {
                    const cat = getCategoryMeta(item.category);
                    return (
                      <tr
                        key={item.id}
                        data-testid="global-search-row"
                        className="hover:bg-slate-50/90 transition-colors"
                      >
                        <td className="py-2 pl-4 pr-2 text-center">
                          <div className="flex justify-center">
                            <ProductThumbnail src={item.imageUrl} alt={item.name} size="sm" />
                          </div>
                        </td>
                        <td className="py-2 px-2.5">
                          <div className="font-medium text-slate-950 leading-snug">{item.name}</div>
                          <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                            <span className="font-semibold text-slate-700">{item.brand}</span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => {
                                onClearSearch();
                                onSelectCategoryTab(item.category);
                              }}
                              className="hover:text-teal-700 hover:underline"
                            >
                              {cat.label}
                            </button>
                            {item.yupooUrl && item.sourceSite && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-teal-700 font-medium">{item.sourceSite}</span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 font-mono text-xs">
                          <a
                            href={item.usfansUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 hover:underline max-w-[165px] truncate"
                          >
                            <span className="truncate">{formatShortUrl(item.usfansUrl)}</span>
                            <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                        </td>
                        <td className="py-2 px-2.5 font-mono text-xs">
                          {item.referenceUrl ? (
                            <a
                              href={item.referenceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-950 hover:underline max-w-[145px] truncate"
                            >
                              <span className="font-sans font-semibold text-slate-500">
                                {formatPlatformLabel(item.platform)}
                              </span>
                              <span className="truncate">
                                {item.itemId ? `#${item.itemId.slice(-6)}` : formatShortUrl(item.referenceUrl)}
                              </span>
                              <ArrowUpRight className="w-3 h-3 shrink-0 text-slate-400" aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2 px-2.5 text-xs whitespace-nowrap">
                          <div className="flex flex-col gap-0.5">
                            <a
                              href={getProductQcUrl(item)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>FindQC</span>
                              <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                            {item.yupooUrl && (
                              <a
                                href={item.yupooUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-teal-700 hover:underline"
                              >
                                <span>
                                  {item.sourceSite === 'AAAAJersey'
                                    ? 'Yupoo (pw: aaaajersey)'
                                    : 'Yupoo QC'}
                                </span>
                                <ArrowUpRight className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-sm font-medium text-slate-950 tabular-nums">
                          {formatCurrency(item.price)}
                        </td>
                        <td className="py-2 pl-2.5 pr-4 text-right font-mono text-xs text-slate-800 tabular-nums">
                          <span className="inline-flex items-center justify-end gap-1 font-medium">
                            <Star
                              className="w-3.5 h-3.5 text-amber-500 fill-amber-500"
                              aria-hidden="true"
                            />
                            {item.rating.toFixed(1)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {paginated.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
                <span className="font-mono tabular-nums">
                  Showing {(paginated.startIndex + 1).toLocaleString()}–
                  {paginated.endIndex.toLocaleString()} of {filteredAndSorted.length.toLocaleString()}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={paginated.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-45"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <span className="font-mono tabular-nums px-1">
                    {paginated.page} / {paginated.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={paginated.page >= paginated.totalPages}
                    onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-45"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
