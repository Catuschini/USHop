import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CategoryTabId,
  ProductItem,
  SortDirection,
  SortField,
  SourcePlatform,
} from '../types/catalog';
import {
  CATEGORY_TABS,
  VERIFIED_YUPOO_SELLERS,
  buildCsvContent,
  filterAndSortProducts,
  formatCurrency,
  formatPlatformLabel,
  formatShortUrl,
  getCategoryMeta,
  getProductQcUrl,
  getTopBrands,
  paginateItems,
  parseMarketplaceLink,
} from '../utils/catalog';
import { ProductThumbnail } from './ProductThumbnail';

interface SpreadsheetViewProps {
  activeCategory: CategoryTabId;
  products: ProductItem[];
  onSelectCategory: (tabId: CategoryTabId) => void;
  onSuggestClothing: (defaultCategory: CategoryTabId) => void;
  onEditProduct: (item: ProductItem) => void;
  onDecodeRowBrand: (item: ProductItem) => void;
  onInlineUpdate: (id: string, patch: Partial<ProductItem>) => void;
  onDeleteProduct: (item: ProductItem) => void;
}

type EditableCell = {
  id: string;
  field: 'price' | 'rating' | 'monthlySales' | 'usfansUrl' | 'referenceUrl';
};

const PAGE_SIZE = 50;

export const SpreadsheetView: React.FC<SpreadsheetViewProps> = ({
  activeCategory,
  products,
  onSelectCategory,
  onSuggestClothing,
  onEditProduct,
  onDecodeRowBrand,
  onInlineUpdate,
  onDeleteProduct,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<SourcePlatform | 'all'>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [sellerFilter, setSellerFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<SortField>('monthlySales');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);
  const [editingCell, setEditingCell] = useState<EditableCell | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [previewItem, setPreviewItem] = useState<ProductItem | null>(null);

  const categoryMeta = getCategoryMeta(activeCategory);

  useEffect(() => {
    setPage(1);
    setBrandFilter('all');
  }, [activeCategory]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, platformFilter, brandFilter, sellerFilter, sortField, sortDirection]);

  const tabCounts = useMemo(() => {
    const map: Record<CategoryTabId, number> = {
      'tops-hoodies': 0,
      'bottoms-denim': 0,
      outerwear: 0,
      footwear: 0,
      accessories: 0,
      furniture: 0,
    };
    for (const p of products) {
      map[p.category] += 1;
    }
    return map;
  }, [products]);

  const tabProducts = useMemo(
    () => products.filter((p) => p.category === activeCategory),
    [products, activeCategory]
  );

  const topBrandsInTab = useMemo(() => getTopBrands(tabProducts, 50), [tabProducts]);

  const rows = useMemo(
    () =>
      filterAndSortProducts(tabProducts, {
        searchQuery,
        platform: platformFilter,
        brand: brandFilter,
        yupooOnly: sellerFilter === 'yupoo-all',
        seller: sellerFilter !== 'all' && sellerFilter !== 'yupoo-all' ? sellerFilter : undefined,
        sortField,
        sortDirection,
      }),
    [tabProducts, searchQuery, platformFilter, brandFilter, sellerFilter, sortField, sortDirection]
  );

  const paginated = useMemo(
    () => paginateItems(rows, page, PAGE_SIZE),
    [rows, page]
  );

  const tabAvgPrice =
    rows.length > 0 ? rows.reduce((acc, r) => acc + r.price, 0) / rows.length : 0;
  const tabAvgRating =
    rows.length > 0 ? rows.reduce((acc, r) => acc + r.rating, 0) / rows.length : 0;

  const startInlineEdit = (
    item: ProductItem,
    field: EditableCell['field']
  ) => {
    setEditingCell({ id: item.id, field });
    setDraftValue(String(item[field] ?? ''));
  };

  const commitInlineEdit = () => {
    if (!editingCell) return;
    const { id, field } = editingCell;
    if (field === 'price') {
      const parsed = Number.parseFloat(draftValue);
      if (Number.isFinite(parsed) && parsed > 0) {
        onInlineUpdate(id, { price: Number(parsed.toFixed(2)) });
      }
    } else if (field === 'rating') {
      const parsed = Number.parseFloat(draftValue);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 5) {
        onInlineUpdate(id, { rating: Number(parsed.toFixed(1)) });
      }
    } else if (field === 'monthlySales') {
      const parsed = Number.parseInt(draftValue, 10);
      if (Number.isFinite(parsed) && parsed >= 0) {
        onInlineUpdate(id, { monthlySales: parsed });
      }
    } else if (field === 'usfansUrl' || field === 'referenceUrl') {
      const trimmed = draftValue.trim();
      const parsedLink = parseMarketplaceLink(trimmed);
      if (parsedLink) {
        onInlineUpdate(id, {
          usfansUrl: parsedLink.usfansUrl,
          referenceUrl: parsedLink.rawUrl,
          qcUrl: parsedLink.qcUrl,
          platform: parsedLink.platform,
          itemId: parsedLink.itemId,
        });
      } else if (
        (field === 'usfansUrl' && trimmed.startsWith('http') && !trimmed.includes('/search?')) ||
        (field === 'referenceUrl' && (!trimmed || trimmed.startsWith('http')))
      ) {
        onInlineUpdate(id, { [field]: trimmed });
      }
    }
    setEditingCell(null);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'name' ? 'asc' : 'desc');
    }
  };

  const handleExportCsv = () => {
    const csv = buildCsvContent(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `usfans-${activeCategory}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    platformFilter !== 'all' ||
    brandFilter !== 'all' ||
    sellerFilter !== 'all';

  return (
    <div className="space-y-4">
      {/* Spreadsheet Workbook Tabs Bar */}
      <div
        role="tablist"
        aria-label="Product category tabs"
        className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 pb-px"
      >
        {CATEGORY_TABS.map((tab) => {
          const isActive = tab.id === activeCategory;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectCategory(tab.id)}
              className={`px-3.5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors flex items-center gap-2 ${
                isActive
                  ? 'border-teal-700 text-teal-800 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-950 hover:bg-slate-100/70 rounded-t-lg'
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {tabCounts[tab.id].toLocaleString()}
              </span>
            </button>
          );
        })}
      </div>

      {/* Sheet Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-950">
              {categoryMeta.label}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {categoryMeta.description} ·{' '}
              <span className="font-mono tabular-nums">{rows.length.toLocaleString()}</span> items ·
              Avg <span className="font-mono tabular-nums">{formatCurrency(tabAvgPrice)}</span> ·{' '}
              <span className="font-mono tabular-nums">{tabAvgRating.toFixed(2)}</span> avg rating
            </p>
          </div>

          <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search brand, item, ID..."
                aria-label={`Filter ${categoryMeta.label}`}
                className="pl-8 pr-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-lg w-44 sm:w-48 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
              />
            </div>

            <select
              aria-label="Filter by brand"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="px-2.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-teal-600 max-w-[155px]"
            >
              <option value="all">All Brands ({topBrandsInTab.length}+)</option>
              {topBrandsInTab.map((entry) => (
                <option key={entry.brand} value={entry.brand}>
                  {entry.brand} ({entry.count})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by seller or Yupoo QC"
              value={sellerFilter}
              onChange={(e) => setSellerFilter(e.target.value)}
              className="px-2.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-teal-600 max-w-[165px]"
            >
              <option value="all">All Sellers</option>
              <option value="yupoo-all">Verified Yupoo QC</option>
              {VERIFIED_YUPOO_SELLERS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by marketplace"
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value as SourcePlatform | 'all')}
              className="px-2.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-teal-600"
            >
              <option value="all">All Markets</option>
              <option value="weidian">Weidian</option>
              <option value="taobao">Taobao</option>
              <option value="1688">1688</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={() => onSuggestClothing(activeCategory)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Suggest Clothing</span>
            </button>
          </div>
        </div>
      </div>

      {/* Spreadsheet Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {rows.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              No matching products in {categoryMeta.label}
            </p>
            <p className="text-sm text-slate-500 mt-1">
              {hasActiveFilters
                ? 'Try clearing your search, brand, or marketplace filter.'
                : 'Suggest a verified item to add it to this public spreadsheet tab.'}
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPlatformFilter('all');
                    setBrandFilter('all');
                    setSellerFilter('all');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => onSuggestClothing(activeCategory)}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                Suggest Clothing
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table
                data-testid="spreadsheet-table"
                className="w-full text-left border-collapse min-w-[1120px]"
              >
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th
                      scope="col"
                      className="py-2.5 pl-3 pr-2 w-10 font-mono border-r border-slate-200/80"
                    >
                      #
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-2.5 border-r border-slate-200/80 min-w-[190px]"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-slate-950"
                      >
                        <span>Brand &amp; Product</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-2 border-r border-slate-200/80 w-16 text-center"
                    >
                      Photo
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-2.5 border-r border-slate-200/80 w-[155px]"
                    >
                      USFANS Product Link
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-2.5 border-r border-slate-200/80 w-[145px]"
                    >
                      Weidian / 1688 / Taobao
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-2.5 border-r border-slate-200/80 w-[135px]"
                    >
                      QC Photos
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-2.5 text-right border-r border-slate-200/80 w-24"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort('price')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 ml-auto"
                      >
                        <span>Price</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-2.5 text-right border-r border-slate-200/80 w-24"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort('rating')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 ml-auto"
                      >
                        <span>Rating</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-2.5 text-right border-r border-slate-200/80 w-24"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort('monthlySales')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 ml-auto whitespace-nowrap"
                      >
                        <span>Sales/mo</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
                      </button>
                    </th>
                    <th scope="col" className="py-2.5 pl-2 pr-3 text-right w-24">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 text-sm">
                  {paginated.slice.map((item, idx) => {
                    const rowNumber = paginated.startIndex + idx + 1;
                    const isEditing = (field: EditableCell['field']) =>
                      editingCell?.id === item.id && editingCell?.field === field;

                    return (
                      <tr
                        key={item.id}
                        data-testid="spreadsheet-row"
                        className="bg-white transition-colors hover:bg-slate-50"
                      >
                        <td className="py-2 pl-3 pr-2 font-mono text-xs text-slate-400 tabular-nums border-r border-slate-200/60">
                          {rowNumber}
                        </td>

                        <td className="py-2 px-2.5 border-r border-slate-200/60">
                          <div className="font-medium text-slate-950 leading-snug">
                            {item.name}
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5 truncate max-w-[240px]">
                            <span className="font-semibold text-slate-700">{item.brand}</span>
                            {item.yupooUrl && item.sourceSite && (
                              <span className="text-teal-700 font-medium truncate">
                                · {item.sourceSite}
                              </span>
                            )}
                            {!item.yupooUrl && item.rawTitle && (
                              <span className="text-slate-400 truncate" title={`Original listing: ${item.rawTitle}`}>
                                · decoded from “{item.rawTitle}”
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Product Image Directly Next to the Links */}
                        <td className="py-1.5 px-2 border-r border-slate-200/60 text-center">
                          <div className="flex justify-center">
                            <ProductThumbnail
                              src={item.imageUrl}
                              alt={item.name}
                              size="sm"
                              onClick={() => setPreviewItem(item)}
                            />
                          </div>
                        </td>

                        {/* Direct USFANS Product Link Column */}
                        <td className="py-2 px-2.5 border-r border-slate-200/60 font-mono text-xs">
                          {isEditing('usfansUrl') ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="url"
                                value={draftValue}
                                onChange={(e) => setDraftValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitInlineEdit();
                                  if (e.key === 'Escape') setEditingCell(null);
                                }}
                                aria-label={`Edit USFANS link for ${item.name}`}
                                className="w-full px-2 py-1 text-xs bg-white border border-teal-600 rounded focus:outline-none"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={commitInlineEdit}
                                aria-label="Save USFANS link"
                                className="p-1 text-teal-700 hover:bg-teal-50 rounded"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCell(null)}
                                aria-label="Cancel edit"
                                className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-1.5 group">
                              <a
                                href={item.usfansUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 hover:underline truncate max-w-[140px]"
                                title={item.usfansUrl}
                              >
                                <span className="truncate">
                                  {formatShortUrl(item.usfansUrl)}
                                </span>
                                <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                              <button
                                type="button"
                                onClick={() => startInlineEdit(item, 'usfansUrl')}
                                aria-label={`Edit USFANS link for ${item.name}`}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-slate-400 hover:text-slate-700 rounded"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </td>

                        {/* Direct Weidian / 1688 / Taobao Link Column */}
                        <td className="py-2 px-2.5 border-r border-slate-200/60 font-mono text-xs">
                          {isEditing('referenceUrl') ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="url"
                                value={draftValue}
                                onChange={(e) => setDraftValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitInlineEdit();
                                  if (e.key === 'Escape') setEditingCell(null);
                                }}
                                aria-label={`Edit source marketplace link for ${item.name}`}
                                className="w-full px-2 py-1 text-xs bg-white border border-teal-600 rounded focus:outline-none"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={commitInlineEdit}
                                aria-label="Save source link"
                                className="p-1 text-teal-700 hover:bg-teal-50 rounded"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-1.5 group">
                              {item.referenceUrl ? (
                                <a
                                  href={item.referenceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-950 hover:underline truncate max-w-[136px]"
                                  title={item.referenceUrl}
                                >
                                  <span className="font-sans font-semibold text-slate-500">
                                    {formatPlatformLabel(item.platform)}
                                  </span>
                                  <span className="truncate text-slate-600">
                                    {item.itemId ? `#${item.itemId.slice(-6)}` : formatShortUrl(item.referenceUrl)}
                                  </span>
                                  <ArrowUpRight className="w-3 h-3 shrink-0 text-slate-400" aria-hidden="true" />
                                </a>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                              <button
                                type="button"
                                onClick={() => startInlineEdit(item, 'referenceUrl')}
                                aria-label={`Edit source marketplace link for ${item.name}`}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-slate-400 hover:text-slate-700 rounded"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </td>

                        {/* Quality Check (FindQC + Seller Yupoo QC Album) */}
                        <td className="py-2 px-2.5 border-r border-slate-200/60 text-xs whitespace-nowrap">
                          <div className="flex flex-col gap-0.5">
                            <a
                              href={getProductQcUrl(item)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:text-emerald-900 hover:underline"
                              title={`Inspect warehouse QC photos for ${item.name} on FindQC`}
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
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-teal-700 hover:underline"
                                title={
                                  item.sourceSite === 'AAAAJersey'
                                    ? 'Open AAAAJersey Yupoo QC Album (password: aaaajersey)'
                                    : `Open ${item.sourceSite || 'Seller'} Yupoo QC Album`
                                }
                              >
                                <span>
                                  {item.sourceSite === 'AAAAJersey'
                                    ? 'Yupoo (pw: aaaajersey)'
                                    : 'Yupoo QC Album'}
                                </span>
                                <ArrowUpRight className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </td>

                        {/* Price Column (Inline Editable) */}
                        <td className="py-2 px-2.5 text-right border-r border-slate-200/60 font-mono text-sm tabular-nums">
                          {isEditing('price') ? (
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={draftValue}
                              onChange={(e) => setDraftValue(e.target.value)}
                              onBlur={commitInlineEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineEdit();
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                              aria-label={`Edit price for ${item.name}`}
                              className="w-20 px-1.5 py-1 text-right text-xs bg-white border border-teal-600 rounded focus:outline-none"
                              autoFocus
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startInlineEdit(item, 'price')}
                              aria-label={`Edit price for ${item.name}, currently ${formatCurrency(item.price)}`}
                              className="font-medium text-slate-950 hover:text-teal-700 hover:underline underline-offset-2"
                            >
                              {formatCurrency(item.price)}
                            </button>
                          )}
                        </td>

                        {/* Rating Column (Inline Editable) */}
                        <td className="py-2 px-2.5 text-right border-r border-slate-200/60 font-mono text-xs tabular-nums">
                          {isEditing('rating') ? (
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="5"
                              value={draftValue}
                              onChange={(e) => setDraftValue(e.target.value)}
                              onBlur={commitInlineEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineEdit();
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                              aria-label={`Edit rating for ${item.name}`}
                              className="w-16 px-1.5 py-1 text-right text-xs bg-white border border-teal-600 rounded focus:outline-none"
                              autoFocus
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startInlineEdit(item, 'rating')}
                              aria-label={`Edit rating for ${item.name}, currently ${item.rating.toFixed(1)}`}
                              className="inline-flex items-center justify-end gap-1 text-slate-800 hover:text-teal-700"
                            >
                              <Star
                                className="w-3.5 h-3.5 text-amber-500 fill-amber-500"
                                aria-hidden="true"
                              />
                              <span className="font-medium">{item.rating.toFixed(1)}</span>
                            </button>
                          )}
                        </td>

                        {/* Monthly Sales Column (Inline Editable) */}
                        <td className="py-2 px-2.5 text-right border-r border-slate-200/60 font-mono text-sm tabular-nums">
                          {isEditing('monthlySales') ? (
                            <input
                              type="number"
                              step="10"
                              min="0"
                              value={draftValue}
                              onChange={(e) => setDraftValue(e.target.value)}
                              onBlur={commitInlineEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineEdit();
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                              aria-label={`Edit monthly sales for ${item.name}`}
                              className="w-20 px-1.5 py-1 text-right text-xs bg-white border border-teal-600 rounded focus:outline-none"
                              autoFocus
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startInlineEdit(item, 'monthlySales')}
                              aria-label={`Edit monthly sales for ${item.name}, currently ${item.monthlySales}`}
                              className="font-medium text-slate-900 hover:text-teal-700"
                            >
                              {item.monthlySales.toLocaleString()}
                            </button>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => onDecodeRowBrand(item)}
                              title="Identify real brand from photo with AI"
                              aria-label={`Decode brand from image for ${item.name}`}
                              className="p-1.5 text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                            >
                              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditProduct(item)}
                              aria-label={`Edit ${item.name}`}
                              className="p-1.5 text-slate-500 hover:text-slate-950 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProduct(item)}
                              aria-label={`Delete ${item.name}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
              <p className="font-mono tabular-nums">
                Showing {(paginated.startIndex + 1).toLocaleString()}–
                {paginated.endIndex.toLocaleString()} of {rows.length.toLocaleString()} products
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={paginated.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 disabled:opacity-45"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <span className="font-mono tabular-nums px-2 text-slate-700">
                  Page {paginated.page} / {paginated.totalPages}
                </span>
                <button
                  type="button"
                  disabled={paginated.page >= paginated.totalPages}
                  onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 disabled:opacity-45"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <p className="text-xs text-slate-500">
        Tip: Click any product photo to inspect full size, click Price/Rating/Link cells to edit inline, or click the sparkle icon on any row to decode disguised listing names using Gemini Vision.
      </p>

      {/* Product Photo Lightbox */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-photo-title"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3
                  id="preview-photo-title"
                  className="font-display text-sm font-bold text-slate-950 truncate"
                >
                  {previewItem.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewItem.brand} · {formatPlatformLabel(previewItem.platform)} ·{' '}
                  {formatCurrency(previewItem.price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Close photo preview"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white p-6 flex items-center justify-center max-h-[60vh]">
              {previewItem.imageUrl ? (
                <img
                  src={previewItem.imageUrl}
                  alt={previewItem.name}
                  referrerPolicy="no-referrer"
                  className="max-h-[50vh] w-auto object-contain rounded-lg"
                />
              ) : (
                <p className="text-sm text-slate-500 py-10">No product image attached yet.</p>
              )}
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={previewItem.usfansUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                >
                  <span>Open on USFANS</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                {previewItem.referenceUrl && (
                  <a
                    href={previewItem.referenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-950 hover:underline"
                  >
                    <span>Open {formatPlatformLabel(previewItem.platform)}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
                <a
                  href={getProductQcUrl(previewItem)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>View QC Photos</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                {previewItem.yupooUrl && (
                  <a
                    href={previewItem.yupooUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-teal-700 hover:underline"
                  >
                    <span>
                      {previewItem.sourceSite === 'AAAAJersey'
                        ? 'Yupoo (pw: aaaajersey)'
                        : 'Yupoo QC Album'}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  const target = previewItem;
                  setPreviewItem(null);
                  onDecodeRowBrand(target);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Identify Brand with AI</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
