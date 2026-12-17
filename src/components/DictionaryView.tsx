import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpRight,
  ArrowUpZA,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { CategoryTabId, DictionarySortMode, ProductItem } from '../types/catalog';
import {
  ALPHABET_LETTERS,
  CATEGORY_TABS,
  buildAlphabeticalDictionary,
  formatCurrency,
  formatPlatformLabel,
  formatShortUrl,
  getAlphabetBucket,
  getCategoryMeta,
  getProductQcUrl,
  paginateItems,
} from '../utils/catalog';
import { ProductThumbnail } from './ProductThumbnail';

interface DictionaryViewProps {
  products: ProductItem[];
  onSelectCategoryTab: (tabId: CategoryTabId) => void;
  onSuggestClothing: (prefillName?: string) => void;
}

const PAGE_SIZE = 50;

export const DictionaryView: React.FC<DictionaryViewProps> = ({
  products,
  onSelectCategoryTab,
  onSuggestClothing,
}) => {
  const [sortMode, setSortMode] = useState<DictionarySortMode>('name');
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc');
  const [selectedLetter, setSelectedLetter] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<CategoryTabId | 'all'>('all');
  const [localFilter, setLocalFilter] = useState('');
  const [page, setPage] = useState(1);
  const [previewItem, setPreviewItem] = useState<ProductItem | null>(null);

  useEffect(() => {
    setPage(1);
  }, [sortMode, direction, selectedLetter, selectedCategory, localFilter]);

  const dictionary = useMemo(
    () =>
      buildAlphabeticalDictionary(products, {
        mode: sortMode,
        letter: selectedLetter,
        category: selectedCategory,
        searchQuery: localFilter,
        direction,
      }),
    [products, sortMode, selectedLetter, selectedCategory, localFilter, direction]
  );

  const paginated = useMemo(
    () => paginateItems(dictionary.items, page, PAGE_SIZE),
    [dictionary.items, page]
  );

  // Group current page items by their active alphabetical bucket for crisp visual section headers
  const groupedSections = useMemo(() => {
    const sections: Array<{ letter: string; items: ProductItem[] }> = [];
    for (const item of paginated.slice) {
      const bucket = getAlphabetBucket(sortMode === 'brand' ? item.brand : item.name);
      const last = sections[sections.length - 1];
      if (last && last.letter === bucket) {
        last.items.push(item);
      } else {
        sections.push({ letter: bucket, items: [item] });
      }
    }
    return sections;
  }, [paginated.slice, sortMode]);

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-950 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
              <span>A–Z Clothing Dictionary</span>
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Every catalog piece organized in strict alphabetical order with direct USFANS, marketplace, and QC photo links.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Dictionary sort field"
              className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200"
            >
              <button
                type="button"
                onClick={() => setSortMode('name')}
                aria-pressed={sortMode === 'name'}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  sortMode === 'name'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                By Item Name
              </button>
              <button
                type="button"
                onClick={() => setSortMode('brand')}
                aria-pressed={sortMode === 'brand'}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  sortMode === 'brand'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                By Brand
              </button>
            </div>

            <button
              type="button"
              onClick={() => setDirection((d) => (d === 'asc' ? 'desc' : 'asc'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
              aria-label={direction === 'asc' ? 'Switch to Z to A order' : 'Switch to A to Z order'}
            >
              {direction === 'asc' ? (
                <>
                  <ArrowDownAZ className="w-4 h-4 text-teal-700" aria-hidden="true" />
                  <span>A → Z</span>
                </>
              ) : (
                <>
                  <ArrowUpZA className="w-4 h-4 text-teal-700" aria-hidden="true" />
                  <span>Z → A</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Category Filter & Quick Filter */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              All Items ({products.length.toLocaleString()})
            </button>
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
                  selectedCategory === tab.id
                    ? 'bg-teal-700 text-white border-teal-700 font-semibold'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative shrink-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={localFilter}
              onChange={(e) => setLocalFilter(e.target.value)}
              placeholder="Filter dictionary..."
              aria-label="Filter alphabetical dictionary"
              className="pl-8 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg w-full sm:w-56 focus:bg-white focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
            />
          </div>
        </div>

        {/* A-Z Alphabet Index Bar */}
        <div
          role="navigation"
          aria-label="Alphabetical letter index"
          className="flex flex-wrap items-center gap-1 pt-2 border-t border-slate-100"
        >
          <button
            type="button"
            onClick={() => setSelectedLetter('ALL')}
            aria-pressed={selectedLetter === 'ALL'}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
              selectedLetter === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            All ({dictionary.totalMatchingBeforeLetter.toLocaleString()})
          </button>

          {ALPHABET_LETTERS.map((letter) => {
            const count = dictionary.letterCounts[letter] ?? 0;
            const isActive = selectedLetter === letter;
            return (
              <button
                key={letter}
                type="button"
                disabled={count === 0}
                onClick={() => setSelectedLetter(letter)}
                aria-pressed={isActive}
                aria-label={`Filter letter ${letter}, ${count} items`}
                title={`${letter}: ${count.toLocaleString()} items`}
                className={`min-w-[30px] h-7 px-1.5 text-xs font-mono font-semibold rounded-md transition-colors ${
                  isActive
                    ? 'bg-teal-700 text-white'
                    : count === 0
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'text-slate-700 hover:bg-teal-50 hover:text-teal-800'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dictionary Entries */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {dictionary.items.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <p className="font-display text-base font-semibold text-slate-900">
              No clothing pieces match this dictionary filter
            </p>
            <p className="text-sm text-slate-500">
              Try picking another letter or suggest a piece you would like added to the spreadsheet.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedLetter('ALL');
                  setSelectedCategory('all');
                  setLocalFilter('');
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                Reset Dictionary
              </button>
              <button
                type="button"
                onClick={() => onSuggestClothing(localFilter || undefined)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Suggest Clothing</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-200">
              {groupedSections.map((section) => (
                <section key={section.letter} aria-label={`Letter ${section.letter}`}>
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span
                      data-testid={`dictionary-letter-heading-${section.letter}`}
                      className="font-display text-sm font-bold text-teal-800 tracking-wide"
                    >
                      {section.letter}
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {(dictionary.letterCounts[section.letter] ?? 0).toLocaleString()} total in {section.letter}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[820px]">
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {section.items.map((item) => {
                          const cat = getCategoryMeta(item.category);
                          return (
                            <tr
                              key={item.id}
                              data-testid="dictionary-row"
                              className="hover:bg-slate-50/90 transition-colors"
                            >
                              <td className="py-2 pl-4 pr-2 w-14">
                                <ProductThumbnail
                                  src={item.imageUrl}
                                  alt={item.name}
                                  size="sm"
                                  onClick={() => setPreviewItem(item)}
                                />
                              </td>
                              <td className="py-2 px-2.5 min-w-[220px]">
                                <div className="font-medium text-slate-950 leading-snug">
                                  {item.name}
                                </div>
                                <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                                  <span className="font-semibold text-slate-700">{item.brand}</span>
                                  <span aria-hidden="true">·</span>
                                  <button
                                    type="button"
                                    onClick={() => onSelectCategoryTab(item.category)}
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
                              <td className="py-2 px-2.5 font-mono text-xs w-44">
                                <a
                                  href={item.usfansUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 hover:underline truncate max-w-[165px]"
                                  title={item.usfansUrl}
                                >
                                  <span className="truncate">{formatShortUrl(item.usfansUrl)}</span>
                                  <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                                </a>
                              </td>
                              <td className="py-2 px-2.5 text-xs whitespace-nowrap w-32">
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
                              <td className="py-2 px-2.5 text-right font-mono text-sm font-medium text-slate-950 tabular-nums w-24">
                                {formatCurrency(item.price)}
                              </td>
                              <td className="py-2 pl-2 pr-4 text-right font-mono text-xs text-slate-700 tabular-nums w-20">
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
                </section>
              ))}
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
              <p className="font-mono tabular-nums">
                Showing {(paginated.startIndex + 1).toLocaleString()}–
                {paginated.endIndex.toLocaleString()} of {dictionary.items.length.toLocaleString()} entries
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

      {/* Photo Preview Lightbox */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dict-preview-title"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3
                  id="dict-preview-title"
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
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center gap-4 text-xs">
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
