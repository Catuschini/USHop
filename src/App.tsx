import React, { useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  BookOpen,
  Bot,
  Flame,
  Loader2,
  Menu,
  Search,
  Shirt,
  Sparkles,
  X,
} from 'lucide-react';
import { SEED_USFANS_CATALOG } from './data/seedCatalog';
import {
  CATEGORY_TABS,
  applyCatalogDelta,
  getCategoryMeta,
  hydrateCompactCatalog,
} from './utils/catalog';
import type {
  CatalogDelta,
  CategoryTabId,
  CompactCatalogRow,
  ProductItem,
  WorkspaceViewId,
} from './types/catalog';
import { BestSellersView } from './components/BestSellersView';
import { SpreadsheetView } from './components/SpreadsheetView';
import { DictionaryView } from './components/DictionaryView';
import { GlobalSearchResultsView } from './components/GlobalSearchResultsView';
import { SideAiPanel, type SideAiTab } from './components/SideAiPanel';
import { ProductModal } from './components/ProductModal';

const DELTA_STORAGE_KEY = 'usfans_sheet_delta_v3';

const EMPTY_DELTA: CatalogDelta = {
  added: [],
  edited: {},
  deletedIds: [],
  replaced: null,
};

function loadCatalogDelta(): CatalogDelta {
  try {
    const raw = window.localStorage.getItem(DELTA_STORAGE_KEY);
    if (!raw) return EMPTY_DELTA;
    const parsed = JSON.parse(raw) as Partial<CatalogDelta>;
    return {
      added: Array.isArray(parsed.added) ? parsed.added : [],
      edited: parsed.edited && typeof parsed.edited === 'object' ? parsed.edited : {},
      deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
      replaced: Array.isArray(parsed.replaced) ? parsed.replaced : null,
    };
  } catch {
    return EMPTY_DELTA;
  }
}

export default function App() {
  // Public catalog: base 5,175+ real catalog + server-shared AI-approved community suggestions + local row edits
  const [baseCatalog, setBaseCatalog] = useState<ProductItem[]>(SEED_USFANS_CATALOG);
  const [communitySuggestions, setCommunitySuggestions] = useState<ProductItem[]>([]);
  const [delta, setDelta] = useState<CatalogDelta>(() => loadCatalogDelta());
  const [isHydratingCatalog, setIsHydratingCatalog] = useState(true);

  const products = useMemo(() => {
    const mergedWithCommunity =
      communitySuggestions.length > 0
        ? [
            ...communitySuggestions,
            ...baseCatalog.filter(
              (baseItem) => !communitySuggestions.some((s) => s.id === baseItem.id)
            ),
          ]
        : baseCatalog;
    return applyCatalogDelta(mergedWithCommunity, delta);
  }, [baseCatalog, communitySuggestions, delta]);

  const [activeView, setActiveView] = useState<WorkspaceViewId>('best-sellers');
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Side AI Chatbot & Clothing Suggestion panel state
  const [desktopAiOpen, setDesktopAiOpen] = useState(true);
  const [mobileAiOpen, setMobileAiOpen] = useState(false);
  const [sideAiTab, setSideAiTab] = useState<SideAiTab>('chat');
  const [suggestPrefillName, setSuggestPrefillName] = useState('');
  const [suggestPrefillCategory, setSuggestPrefillCategory] = useState<CategoryTabId | 'auto'>(
    'auto'
  );
  const [queuedChatPrompt, setQueuedChatPrompt] = useState<{ id: number; text: string } | null>(
    null
  );

  // Row edit / brand-decode modal (only for editing/decoding existing rows)
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [autoDecodeModal, setAutoDecodeModal] = useState(false);
  const [modalDefaultCategory, setModalDefaultCategory] = useState<CategoryTabId>('outerwear');
  const [pendingDelete, setPendingDelete] = useState<ProductItem | null>(null);

  // Inline notification banner
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Hydrate full 5,175+ catalog bundle + shared public AI-approved community suggestions
  useEffect(() => {
    let cancelled = false;
    const catalogUrl = `${import.meta.env.BASE_URL}usfans-catalog.json`;
    const isStaticGithubPages = window.location.hostname.endsWith('.github.io');
    Promise.all([
      fetch(catalogUrl)
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      isStaticGithubPages
        ? Promise.resolve(null)
        : fetch('/api/suggestions')
            .then((res) => {
              const ct = res.headers.get('content-type') || '';
              return res.ok && ct.includes('application/json') ? res.json() : null;
            })
            .catch(() => null),
    ])
      .then(([catalogRows, suggestionsData]) => {
        if (cancelled) return;
        if (Array.isArray(catalogRows) && catalogRows.length > 0) {
          setBaseCatalog(hydrateCompactCatalog(catalogRows as CompactCatalogRow[]));
        }
        if (suggestionsData && Array.isArray(suggestionsData.items)) {
          setCommunitySuggestions(suggestionsData.items as ProductItem[]);
        }
      })
      .finally(() => {
        if (!cancelled) setIsHydratingCatalog(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(DELTA_STORAGE_KEY, JSON.stringify(delta));
    } catch {
      // Ignore storage quota errors
    }
  }, [delta]);

  useEffect(() => {
    if (!bannerMessage) return;
    const t = window.setTimeout(() => setBannerMessage(null), 5000);
    return () => window.clearTimeout(t);
  }, [bannerMessage]);

  const tabCounts = useMemo(() => {
    const counts: Record<CategoryTabId, number> = {
      'tops-hoodies': 0,
      'bottoms-denim': 0,
      outerwear: 0,
      footwear: 0,
      accessories: 0,
      furniture: 0,
    };
    for (const p of products) {
      counts[p.category] += 1;
    }
    return counts;
  }, [products]);

  const handleOpenSuggestPanel = (options?: {
    name?: string;
    category?: CategoryTabId | 'auto';
  }) => {
    setSuggestPrefillName(options?.name ?? '');
    setSuggestPrefillCategory(options?.category ?? 'auto');
    setSideAiTab('suggest');
    if (window.innerWidth >= 1280) {
      setDesktopAiOpen(true);
    } else {
      setMobileAiOpen(true);
    }
  };

  const handleAskAiPrompt = (promptText: string) => {
    setSideAiTab('chat');
    if (window.innerWidth >= 1280) {
      setDesktopAiOpen(true);
    } else {
      setMobileAiOpen(true);
    }
    setQueuedChatPrompt({ id: Date.now(), text: promptText });
  };

  const handleSuggestionApproved = (newItem: ProductItem) => {
    setCommunitySuggestions((prev) => [newItem, ...prev.filter((p) => p.id !== newItem.id)]);
    setBannerMessage(
      `AI approved & added "${newItem.name}" publicly to ${getCategoryMeta(newItem.category).label}.`
    );
  };

  const handleSaveProduct = (data: Omit<ProductItem, 'id'>, existingId?: string) => {
    if (existingId) {
      setDelta((prev) => ({
        ...prev,
        edited: {
          ...prev.edited,
          [existingId]: { ...data },
        },
      }));
      setBannerMessage(`Updated "${data.name}".`);
    }
  };

  const handleInlineUpdate = (id: string, patch: Partial<ProductItem>) => {
    setDelta((prev) => ({
      ...prev,
      edited: {
        ...prev.edited,
        [id]: { ...(prev.edited[id] ?? {}), ...patch },
      },
    }));
  };

  const confirmDeleteProduct = () => {
    if (!pendingDelete) return;
    const targetId = pendingDelete.id;
    const targetName = pendingDelete.name;
    setDelta((prev) => ({
      ...prev,
      added: prev.added.filter((item) => item.id !== targetId),
      deletedIds: prev.deletedIds.includes(targetId)
        ? prev.deletedIds
        : [...prev.deletedIds, targetId],
    }));
    setBannerMessage(`Removed "${targetName}" from your view.`);
    setPendingDelete(null);
  };

  const openEditProductModal = (item: ProductItem, autoDecode = false) => {
    setEditingProduct(item);
    setAutoDecodeModal(autoDecode);
    setModalDefaultCategory(item.category);
    setProductModalOpen(true);
  };

  const navigateToView = (view: WorkspaceViewId) => {
    setGlobalSearchQuery('');
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const isCategoryView = CATEGORY_TABS.some((t) => t.id === activeView);
  const isSearchingGlobally = globalSearchQuery.trim().length > 0;

  const currentBreadcrumb = useMemo(() => {
    if (isSearchingGlobally) return 'Search Results';
    if (activeView === 'best-sellers') return 'Best Sellers';
    if (activeView === 'dictionary') return 'A–Z Dictionary';
    return getCategoryMeta(activeView as CategoryTabId).label;
  }, [activeView, isSearchingGlobally]);

  const clothingTabs = CATEGORY_TABS.filter((t) => t.group === 'Clothing');
  const furnitureTab = CATEGORY_TABS.find((t) => t.id === 'furniture')!;

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-slate-200 shrink-0">
        <span className="font-display text-base font-bold tracking-tight text-slate-950 whitespace-nowrap">
          USFANS Sheet Studio
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Workbook navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-2.5 text-xs font-semibold text-slate-400 mb-1.5">Overview</p>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => navigateToView('best-sellers')}
              className={`w-full flex items-center justify-between px-2.5 py-2 text-sm rounded-lg transition-colors ${
                !isSearchingGlobally && activeView === 'best-sellers'
                  ? 'bg-teal-50 text-teal-900 font-semibold'
                  : 'text-slate-700 hover:bg-slate-100 font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Flame className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span className="truncate">Best Sellers</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigateToView('dictionary')}
              className={`w-full flex items-center justify-between px-2.5 py-2 text-sm rounded-lg transition-colors ${
                !isSearchingGlobally && activeView === 'dictionary'
                  ? 'bg-teal-50 text-teal-900 font-semibold'
                  : 'text-slate-700 hover:bg-slate-100 font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <BookOpen
                  className={`w-4 h-4 shrink-0 ${
                    !isSearchingGlobally && activeView === 'dictionary'
                      ? 'text-teal-700'
                      : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">A–Z Dictionary</span>
              </span>
              <span className="font-mono text-[11px] text-slate-400">A–Z</span>
            </button>
          </div>
        </div>

        <div>
          <p className="px-2.5 text-xs font-semibold text-slate-400 mb-1.5">Clothing Tabs</p>
          <div className="space-y-0.5">
            {clothingTabs.map((tab) => {
              const active = !isSearchingGlobally && activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateToView(tab.id)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 text-sm rounded-lg transition-colors ${
                    active
                      ? 'bg-teal-50 text-teal-900 font-semibold'
                      : 'text-slate-700 hover:bg-slate-100 font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Shirt
                      className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{tab.label}</span>
                  </span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {tabCounts[tab.id].toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-2.5 text-xs font-semibold text-slate-400 mb-1.5">Home &amp; Living</p>
          <button
            type="button"
            onClick={() => navigateToView('furniture')}
            className={`w-full flex items-center justify-between px-2.5 py-2 text-sm rounded-lg transition-colors ${
              !isSearchingGlobally && activeView === 'furniture'
                ? 'bg-teal-50 text-teal-900 font-semibold'
                : 'text-slate-700 hover:bg-slate-100 font-medium'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Armchair className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span className="truncate">{furnitureTab.label}</span>
            </span>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {tabCounts.furniture.toLocaleString()}
            </span>
          </button>
        </div>
      </nav>

      {/* Public Catalog Footer */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5 shrink-0">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 truncate">
            Open Public Catalog
          </p>
          <p className="text-[11px] text-slate-500">
            {products.length.toLocaleString()} luxury &amp; streetwear finds · 100% QC linked
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            handleOpenSuggestPanel({
              category: isCategoryView ? (activeView as CategoryTabId) : 'auto',
            });
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Suggest Clothing</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900 flex">
      {/* Desktop Left Navigation Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 shadow-xl">
            {navContent}
          </aside>
        </div>
      )}

      {/* Center Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header with Global Search Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 min-h-16 px-4 sm:px-6 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-950 rounded-lg shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <h1 className="font-display font-bold text-slate-950 truncate">
                {currentBreadcrumb}
              </h1>
              {isHydratingCatalog && (
                <Loader2
                  className="w-3.5 h-3.5 text-teal-700 animate-spin shrink-0"
                  aria-hidden="true"
                />
              )}
            </div>
          </div>

          {/* Prominent Global Search Bar */}
          <div className="order-3 sm:order-2 w-full sm:flex-1 sm:max-w-md relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={globalSearchQuery}
              onChange={(e) => setGlobalSearchQuery(e.target.value)}
              placeholder={`Search all ${products.length.toLocaleString()} items, brands, shoes...`}
              aria-label="Search entire catalog"
              className="w-full pl-9 pr-8 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 transition-colors"
            />
            {globalSearchQuery && (
              <button
                type="button"
                onClick={() => setGlobalSearchQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Header Actions: Suggest Clothing + Side AI Chat Toggle */}
          <div className="order-2 sm:order-3 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleOpenSuggestPanel({
                  category: isCategoryView ? (activeView as CategoryTabId) : 'auto',
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Suggest Clothing</span>
              <span className="sm:hidden">Suggest</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSideAiTab('chat');
                if (window.innerWidth >= 1280) {
                  setDesktopAiOpen((prev) => !prev);
                } else {
                  setMobileAiOpen((prev) => !prev);
                }
              }}
              aria-label="Toggle AI Catalog Assistant"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                desktopAiOpen
                  ? 'bg-teal-50 text-teal-900 border-teal-200 hover:bg-teal-100'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Bot className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
              <span className="hidden md:inline">AI Chat</span>
            </button>
          </div>
        </header>

        {/* Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1280px] w-full mx-auto space-y-5">
          {bannerMessage && (
            <div
              role="status"
              className="px-4 py-3 bg-teal-50 border border-teal-200 text-teal-900 rounded-lg text-sm flex items-center justify-between gap-4"
            >
              <span>{bannerMessage}</span>
              <button
                type="button"
                onClick={() => setBannerMessage(null)}
                aria-label="Dismiss notification"
                className="text-teal-700 hover:text-teal-950"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {isSearchingGlobally ? (
            <GlobalSearchResultsView
              query={globalSearchQuery.trim()}
              products={products}
              onClearSearch={() => setGlobalSearchQuery('')}
              onSelectCategoryTab={(tabId) => navigateToView(tabId)}
              onAskAiAboutQuery={(q) => handleAskAiPrompt(q)}
              onSuggestItem={(prefill) => handleOpenSuggestPanel({ name: prefill })}
            />
          ) : (
            <>
              {activeView === 'best-sellers' && (
                <BestSellersView
                  products={products}
                  onSelectCategoryTab={(tabId) => navigateToView(tabId)}
                  onOpenDictionary={() => navigateToView('dictionary')}
                  onSuggestClothing={() => handleOpenSuggestPanel()}
                  onEditProduct={(item) => openEditProductModal(item, false)}
                />
              )}

              {activeView === 'dictionary' && (
                <DictionaryView
                  products={products}
                  onSelectCategoryTab={(tabId) => navigateToView(tabId)}
                  onSuggestClothing={(prefill) => handleOpenSuggestPanel({ name: prefill })}
                />
              )}

              {isCategoryView && (
                <SpreadsheetView
                  activeCategory={activeView as CategoryTabId}
                  products={products}
                  onSelectCategory={(tabId) => navigateToView(tabId)}
                  onSuggestClothing={(cat) => handleOpenSuggestPanel({ category: cat })}
                  onEditProduct={(item) => openEditProductModal(item, false)}
                  onDecodeRowBrand={(item) => openEditProductModal(item, true)}
                  onInlineUpdate={handleInlineUpdate}
                  onDeleteProduct={(item) => setPendingDelete(item)}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Desktop Docked Right-Side AI Chatbot & Clothing Suggestion Panel */}
      {desktopAiOpen && (
        <aside
          aria-label="AI Catalog Chatbot and Clothing Suggestions"
          className="hidden xl:flex xl:flex-col w-[360px] shrink-0 bg-white border-l border-slate-200 sticky top-0 h-screen"
        >
          <SideAiPanel
            activeTab={sideAiTab}
            onTabChange={setSideAiTab}
            products={products}
            totalCatalogCount={products.length}
            communitySuggestions={communitySuggestions}
            prefillSuggestName={suggestPrefillName}
            prefillSuggestCategory={suggestPrefillCategory}
            queuedChatPrompt={queuedChatPrompt}
            onSuggestionApproved={handleSuggestionApproved}
            onSelectCategoryTab={(tabId) => navigateToView(tabId)}
            onOpenGlobalSearch={(q) => setGlobalSearchQuery(q)}
          />
        </aside>
      )}

      {/* Mobile / Tablet Slide-Over AI Chatbot & Clothing Suggestion Drawer */}
      {mobileAiOpen && (
        <div className="fixed inset-0 z-40 xl:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileAiOpen(false)}
          />
          <aside
            aria-label="AI Catalog Chatbot and Clothing Suggestions"
            className="relative z-10 w-[360px] max-w-[92vw] bg-white h-full border-l border-slate-200 shadow-2xl"
          >
            <SideAiPanel
              activeTab={sideAiTab}
              onTabChange={setSideAiTab}
              products={products}
              totalCatalogCount={products.length}
              communitySuggestions={communitySuggestions}
              prefillSuggestName={suggestPrefillName}
              prefillSuggestCategory={suggestPrefillCategory}
              queuedChatPrompt={queuedChatPrompt}
              onSuggestionApproved={handleSuggestionApproved}
              onSelectCategoryTab={(tabId) => navigateToView(tabId)}
              onOpenGlobalSearch={(q) => setGlobalSearchQuery(q)}
              onCloseMobile={() => setMobileAiOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Row Edit / Brand-Decode Modal */}
      <ProductModal
        isOpen={productModalOpen}
        editingItem={editingProduct}
        defaultCategory={modalDefaultCategory}
        autoTriggerDecode={autoDecodeModal}
        onClose={() => {
          setProductModalOpen(false);
          setAutoDecodeModal(false);
        }}
        onSave={handleSaveProduct}
      />

      {/* Delete Product Confirmation Dialog */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <h2
              id="delete-confirm-title"
              className="font-display text-base font-bold text-slate-950"
            >
              Remove product row?
            </h2>
            <p className="text-sm text-slate-600">
              Remove <span className="font-semibold text-slate-900">{pendingDelete.name}</span> from
              your {getCategoryMeta(pendingDelete.category).label} view?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteProduct}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Remove Row
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
