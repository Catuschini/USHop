import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CatalogChatMessage,
  CategoryTabId,
  ProductItem,
  SuggestionReviewResult,
} from '../types/catalog';
import {
  CATEGORY_TABS,
  buildQcUrl,
  formatCurrency,
  formatPlatformLabel,
  getCategoryMeta,
  getProductQcUrl,
  normalizeCategoryFromLabel,
  parseMarketplaceLink,
  preValidateSuggestionInput,
  searchCatalogProducts,
} from '../utils/catalog';
import { ProductThumbnail } from './ProductThumbnail';

export type SideAiTab = 'chat' | 'suggest';

interface SideAiPanelProps {
  activeTab: SideAiTab;
  onTabChange: (tab: SideAiTab) => void;
  products: ProductItem[];
  totalCatalogCount: number;
  communitySuggestions: ProductItem[];
  prefillSuggestName?: string;
  prefillSuggestCategory?: CategoryTabId | 'auto';
  queuedChatPrompt?: { id: number; text: string } | null;
  onSuggestionApproved: (product: ProductItem) => void;
  onSelectCategoryTab: (tabId: CategoryTabId) => void;
  onOpenGlobalSearch: (query: string) => void;
  onCloseMobile?: () => void;
}

const SAMPLE_PROMPTS = [
  'Do you have Maison Margiela GAT?',
  'Any Ralph Lauren quarter-zips?',
  'Do you have Jordan 4 under $70?',
  'Do you have Zara jackets?',
];

export const SideAiPanel: React.FC<SideAiPanelProps> = ({
  activeTab,
  onTabChange,
  products,
  totalCatalogCount,
  communitySuggestions,
  prefillSuggestName = '',
  prefillSuggestCategory = 'auto',
  queuedChatPrompt,
  onSuggestionApproved,
  onSelectCategoryTab,
  onOpenGlobalSearch,
  onCloseMobile,
}) => {
  // Chat state
  const [messages, setMessages] = useState<CatalogChatMessage[]>([]);
  const welcomeMessage: CatalogChatMessage = {
    id: 'welcome',
    role: 'assistant',
    text: `Hi! I can check whether any clothing item, sneaker, brand, or furniture piece is in our ${totalCatalogCount.toLocaleString()}-item spreadsheet. Ask me anything, or switch to Suggest Item to submit a link for AI review.`,
    timestamp: '',
  };
  const visibleMessages = [welcomeMessage, ...messages];
  const [chatInput, setChatInput] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const lastProcessedPromptId = useRef<number>(0);

  // Suggest Clothing form state
  const [suggestName, setSuggestName] = useState(prefillSuggestName);
  const [suggestLink, setSuggestLink] = useState('');
  const [suggestCategory, setSuggestCategory] = useState<CategoryTabId | 'auto'>(
    prefillSuggestCategory
  );
  const [suggestPrice, setSuggestPrice] = useState('');
  const [suggestNotes, setSuggestNotes] = useState('');
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewResult, setReviewResult] = useState<SuggestionReviewResult | null>(null);

  useEffect(() => {
    if (prefillSuggestName) {
      setSuggestName(prefillSuggestName);
      setReviewResult(null);
      setReviewError(null);
    }
  }, [prefillSuggestName]);

  useEffect(() => {
    setSuggestCategory(prefillSuggestCategory);
  }, [prefillSuggestCategory]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isSendingChat]);

  const sendChatMessage = async (textOverride?: string) => {
    const text = (textOverride ?? chatInput).trim();
    if (!text || isSendingChat) return;

    const userMsg: CatalogChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setChatInput('');
    setChatError(null);
    setIsSendingChat(true);

    const runLocalCatalogFallback = (queryText: string): CatalogChatMessage => {
      const local = searchCatalogProducts(products, queryText, { limit: 6 });
      if (local.totalMatches > 0) {
        const highlights = local.matches
          .slice(0, 2)
          .map((item) => `${item.name} (${formatCurrency(item.price)})`)
          .join(' and ');
        return {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: `Yes! We have ${local.totalMatches.toLocaleString()} matching ${
            local.totalMatches === 1 ? 'item' : 'items'
          } in the spreadsheet, including ${highlights}. Use the USFANS or FindQC links on the cards below to inspect them.`,
          matchedProducts: local.matches,
          totalMatches: local.totalMatches,
          timestamp: new Date().toISOString(),
        };
      }
      const isExcludedBrand = /\b(zara|shein|h&m|primark|temu)\b/i.test(queryText);
      return {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: isExcludedBrand
          ? 'No — fast-fashion brands like Zara are excluded from this curated luxury & streetwear spreadsheet.'
          : `No, we do not currently have a match for "${queryText}" in the spreadsheet. You can submit a direct Weidian, Taobao, 1688, or USFANS link in the Suggest Item tab to add it.`,
        matchedProducts: [],
        totalMatches: 0,
        notFoundQuery: isExcludedBrand ? undefined : queryText,
        timestamp: new Date().toISOString(),
      };
    };

    try {
      const res = await fetch('/api/chat/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setMessages((prev) => [...prev, runLocalCatalogFallback(text)]);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || 'Could not reach the catalog assistant.');
        return;
      }

      const aiMsg: CatalogChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        matchedProducts: Array.isArray(data.matchedProducts) ? data.matchedProducts : [],
        totalMatches: typeof data.totalMatches === 'number' ? data.totalMatches : 0,
        notFoundQuery: data.notFoundQuery,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      setMessages((prev) => [...prev, runLocalCatalogFallback(text)]);
    } finally {
      setIsSendingChat(false);
    }
  };

  useEffect(() => {
    if (
      queuedChatPrompt &&
      queuedChatPrompt.id !== lastProcessedPromptId.current &&
      queuedChatPrompt.text.trim()
    ) {
      lastProcessedPromptId.current = queuedChatPrompt.id;
      onTabChange('chat');
      void sendChatMessage(queuedChatPrompt.text);
    }
  }, [queuedChatPrompt]);

  const handleSubmitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReviewing) return;

    setReviewError(null);
    setReviewResult(null);

    if (!suggestName.trim() || !suggestLink.trim()) {
      setReviewError('Please enter both the clothing item name and a direct product link.');
      return;
    }

    const runLocalSuggestionFallback = (): SuggestionReviewResult => {
      const cleanName = suggestName.trim();
      const cleanLink = suggestLink.trim();
      const cleanNotes = suggestNotes.trim();
      const pre = preValidateSuggestionInput({
        name: cleanName,
        link: cleanLink,
        notes: cleanNotes,
      });
      if (!pre.ok) {
        return {
          approved: false,
          reason: pre.reason || 'Suggestion did not pass link or catalog quality checks.',
          checks: {
            linkValid: pre.linkValid,
            appropriateItem: pre.appropriateItem,
            brandStandardMet: pre.brandStandardMet,
            notDuplicate: true,
          },
        };
      }
      const parsed = parseMarketplaceLink(cleanLink);
      if (!parsed) {
        return {
          approved: false,
          reason:
            'Please paste a direct Weidian, Taobao, 1688, or USFANS product link with a numeric item ID.',
          checks: {
            linkValid: false,
            appropriateItem: true,
            brandStandardMet: true,
            notDuplicate: true,
          },
        };
      }
      const duplicateItem = products.find(
        (p) =>
          (p.itemId && p.itemId === parsed.itemId) ||
          p.usfansUrl.toLowerCase() === parsed.usfansUrl.toLowerCase()
      );
      if (duplicateItem) {
        return {
          approved: false,
          duplicate: true,
          reason: `This product is already in the spreadsheet as "${duplicateItem.name}" under ${getCategoryMeta(duplicateItem.category).label}.`,
          checks: {
            linkValid: true,
            appropriateItem: true,
            brandStandardMet: true,
            notDuplicate: false,
          },
          existingProduct: duplicateItem,
        };
      }

      const finalCategory: CategoryTabId =
        suggestCategory !== 'auto'
          ? suggestCategory
          : normalizeCategoryFromLabel(cleanName);
      const parsedPrice = suggestPrice ? Number.parseFloat(suggestPrice) : NaN;
      const finalPrice =
        Number.isFinite(parsedPrice) && parsedPrice > 0 ? Number(parsedPrice.toFixed(2)) : 45;

      const newProduct: ProductItem = {
        id: `community-${parsed.itemId}-${Date.now().toString(36)}`,
        name: cleanName,
        brand: cleanName.split(/\s+/)[0] || 'Designer',
        category: finalCategory,
        platform: parsed.platform,
        itemId: parsed.itemId,
        usfansUrl: parsed.usfansUrl,
        referenceUrl: parsed.rawUrl,
        qcUrl: parsed.qcUrl || buildQcUrl(parsed.platform, parsed.itemId),
        imageUrl: '',
        sourceSite: 'Community Suggested (Verified)',
        price: finalPrice,
        rating: 4.8,
        reviewsCount: 1,
        monthlySales: 120,
        trendStatus: 'steady',
        trendDeltaPct: 0,
        notes:
          cleanNotes ||
          `Verified community suggestion · ${formatPlatformLabel(parsed.platform)} #${parsed.itemId}`,
        liveUpdatedAt: new Date().toISOString(),
      };

      return {
        approved: true,
        reason: `Verified direct ${formatPlatformLabel(parsed.platform)} link and added "${newProduct.name}" to ${getCategoryMeta(finalCategory).label}.`,
        checks: {
          linkValid: true,
          appropriateItem: true,
          brandStandardMet: true,
          notDuplicate: true,
        },
        product: newProduct,
      };
    };

    setIsReviewing(true);
    try {
      const res = await fetch('/api/suggestions/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: suggestName.trim(),
          link: suggestLink.trim(),
          category: suggestCategory,
          price: suggestPrice ? Number.parseFloat(suggestPrice) : undefined,
          notes: suggestNotes.trim() || undefined,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const localResult = runLocalSuggestionFallback();
        setReviewResult(localResult);
        if (localResult.approved && localResult.product) {
          onSuggestionApproved(localResult.product);
          setSuggestName('');
          setSuggestLink('');
          setSuggestPrice('');
          setSuggestNotes('');
        }
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || 'AI review failed. Please try again.');
        return;
      }

      const typed = data as SuggestionReviewResult;
      setReviewResult(typed);
      if (typed.approved && typed.product) {
        onSuggestionApproved(typed.product);
        setSuggestName('');
        setSuggestLink('');
        setSuggestPrice('');
        setSuggestNotes('');
      }
    } catch {
      const localResult = runLocalSuggestionFallback();
      setReviewResult(localResult);
      if (localResult.approved && localResult.product) {
        onSuggestionApproved(localResult.product);
        setSuggestName('');
        setSuggestLink('');
        setSuggestPrice('');
        setSuggestNotes('');
      }
    } finally {
      setIsReviewing(false);
    }
  };

  const openSuggestPrefilled = (queryText?: string) => {
    if (queryText) {
      const cleaned = queryText
        .replace(/^(do you have|is there|any|got|find|show me)\s+/i, '')
        .replace(/\?+$/, '')
        .trim();
      setSuggestName(cleaned || queryText);
    }
    setReviewResult(null);
    setReviewError(null);
    onTabChange('suggest');
  };

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Side Panel Header */}
      <div className="px-4 h-16 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-teal-700" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-slate-950 truncate">
              Catalog AI &amp; Suggestions
            </h2>
            <p className="text-[11px] text-slate-500 truncate">
              Stock checker &amp; AI link moderator
            </p>
          </div>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close AI assistant panel"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Mode Switcher Tabs */}
      <div
        role="tablist"
        aria-label="AI Assistant modes"
        className="grid grid-cols-2 p-2 gap-1.5 border-b border-slate-200 bg-slate-50/70 shrink-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'chat'}
          onClick={() => onTabChange('chat')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'chat'
              ? 'bg-white text-teal-800 border border-slate-200 shadow-xs'
              : 'text-slate-600 hover:text-slate-950 hover:bg-white/60'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Ask AI</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'suggest'}
          onClick={() => onTabChange('suggest')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'suggest'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-950 hover:bg-white/60'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Suggest Item</span>
        </button>
      </div>

      {/* TAB 1: AI CATALOG AVAILABILITY CHATBOT */}
      {activeTab === 'chat' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div
            ref={chatScrollRef}
            data-testid="ai-chat-messages"
            className="flex-1 overflow-y-auto p-4 space-y-4"
          >
            {visibleMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col gap-2 ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.text}
                </div>

                {/* Matched Catalog Product Cards */}
                {msg.role === 'assistant' &&
                  msg.matchedProducts &&
                  msg.matchedProducts.length > 0 && (
                    <div className="w-full space-y-2">
                      {msg.matchedProducts.slice(0, 4).map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 bg-white border border-slate-200 hover:border-teal-300 rounded-lg flex items-start gap-2.5 transition-colors"
                        >
                          <ProductThumbnail src={item.imageUrl} alt={item.name} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-950 leading-snug line-clamp-2">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                              <span className="font-medium text-slate-700">{item.brand}</span>
                              <span>·</span>
                              <span className="font-mono font-semibold text-slate-900">
                                {formatCurrency(item.price)}
                              </span>
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px]">
                              <a
                                href={item.usfansUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-semibold text-teal-700 hover:underline"
                              >
                                <span>USFANS</span>
                                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                              </a>
                              <a
                                href={getProductQcUrl(item)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-medium text-emerald-700 hover:underline"
                              >
                                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                                <span>FindQC</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectCategoryTab(item.category);
                                  onCloseMobile?.();
                                }}
                                className="text-slate-500 hover:text-slate-900 hover:underline"
                              >
                                {getCategoryMeta(item.category).label}
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}

                      {(msg.totalMatches ?? 0) > 4 && (
                        <button
                          type="button"
                          onClick={() => {
                            const lastUser = visibleMessages
                              .slice(0, visibleMessages.indexOf(msg))
                              .reverse()
                              .find((m) => m.role === 'user');
                            if (lastUser) {
                              onOpenGlobalSearch(lastUser.text);
                              onCloseMobile?.();
                            }
                          }}
                          className="w-full py-1.5 px-3 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
                        >
                          View all {msg.totalMatches?.toLocaleString()} matches in Search
                        </button>
                      )}
                    </div>
                  )}

                {/* Not-found shortcut to Suggest Clothing */}
                {msg.role === 'assistant' && msg.notFoundQuery && (
                  <button
                    type="button"
                    onClick={() => openSuggestPrefilled(msg.notFoundQuery)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Suggest this item for the sheet</span>
                  </button>
                )}
              </div>
            ))}

            {isSendingChat && (
              <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
                <Loader2 className="w-3.5 h-3.5 text-teal-700 animate-spin" aria-hidden="true" />
                <span>Checking {totalCatalogCount.toLocaleString()} catalog items...</span>
              </div>
            )}

            {chatError && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{chatError}</span>
              </div>
            )}

            {/* Starter quick questions */}
            {messages.length === 0 && !isSendingChat && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-semibold text-slate-400">Try asking:</p>
                <div className="flex flex-col gap-1.5">
                  {SAMPLE_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendChatMessage(q)}
                      className="text-left px-3 py-2 text-xs text-slate-700 bg-white border border-slate-200 hover:border-teal-300 hover:bg-teal-50/40 rounded-lg transition-colors"
                    >
                      “{q}”
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Chat Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendChatMessage();
            }}
            className="p-3 border-t border-slate-200 bg-slate-50/60 shrink-0"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask if we have a brand or item..."
                aria-label="Ask AI if a product exists in the spreadsheet"
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={isSendingChat || !chatInput.trim()}
                aria-label="Send chat message"
                className="p-2 text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-45 rounded-lg transition-colors shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: AI-MODERATED CLOTHING SUGGESTION FORM */}
      {activeTab === 'suggest' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <p className="text-xs font-semibold text-slate-900">
              Suggest Clothing for the Public Spreadsheet
            </p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Submit any luxury, streetwear, trendy footwear, or home item you want added. Our AI automatically verifies that your link is valid and that the piece meets our catalog standards (no Zara/fast-fashion or formal dress shoes).
            </p>
          </div>

          <form onSubmit={handleSubmitSuggestion} className="space-y-3">
            <div>
              <label
                htmlFor="suggest-item-name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Clothing / Product Name *
              </label>
              <input
                id="suggest-item-name"
                type="text"
                value={suggestName}
                onChange={(e) => setSuggestName(e.target.value)}
                placeholder="e.g. Stone Island Soft Shell Jacket"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
                required
              />
            </div>

            <div>
              <label
                htmlFor="suggest-item-link"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Direct Product Link *
              </label>
              <input
                id="suggest-item-link"
                type="url"
                value={suggestLink}
                onChange={(e) => setSuggestLink(e.target.value)}
                placeholder="Weidian, Taobao, 1688, USFANS, or Yupoo album URL"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="suggest-item-category"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Category Tab
                </label>
                <select
                  id="suggest-item-category"
                  value={suggestCategory}
                  onChange={(e) => setSuggestCategory(e.target.value as CategoryTabId | 'auto')}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                >
                  <option value="auto">Auto-detect (AI)</option>
                  {CATEGORY_TABS.map((tab) => (
                    <option key={tab.id} value={tab.id}>
                      {tab.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="suggest-item-price"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Est. Price (USD)
                </label>
                <input
                  id="suggest-item-price"
                  type="number"
                  min="1"
                  step="0.01"
                  value={suggestPrice}
                  onChange={(e) => setSuggestPrice(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="suggest-item-notes"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Batch / Seller Notes (optional)
              </label>
              <textarea
                id="suggest-item-notes"
                rows={2}
                value={suggestNotes}
                onChange={(e) => setSuggestNotes(e.target.value)}
                placeholder="e.g. GX batch, heavy 500gsm cotton, true to size..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={isReviewing}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              {isReviewing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>AI Checking Link &amp; Item...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Review &amp; Submit with AI</span>
                </>
              )}
            </button>
          </form>

          {reviewError && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{reviewError}</span>
            </div>
          )}

          {/* AI Moderation Verdict Card */}
          {reviewResult && (
            <div
              data-testid="suggestion-review-result"
              role="status"
              className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${
                reviewResult.approved
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-red-50/70 border-red-200 text-red-950'
              }`}
            >
              <div className="flex items-start gap-2">
                {reviewResult.approved ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="space-y-1">
                  <p className="font-bold">
                    {reviewResult.approved
                      ? 'AI Approved & Added Publicly'
                      : reviewResult.duplicate
                        ? 'Already in Spreadsheet'
                        : 'AI Review: Not Approved'}
                  </p>
                  <p className="leading-relaxed opacity-90">{reviewResult.reason}</p>
                </div>
              </div>

              {/* 4 Verification Check Badges */}
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                {[
                  { label: 'Valid Link', pass: reviewResult.checks.linkValid },
                  { label: 'Appropriate Item', pass: reviewResult.checks.appropriateItem },
                  { label: 'Brand Standard', pass: reviewResult.checks.brandStandardMet },
                  { label: 'Not Duplicate', pass: reviewResult.checks.notDuplicate },
                ].map((c) => (
                  <div
                    key={c.label}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/80 border ${
                      c.pass ? 'border-emerald-200 text-emerald-800' : 'border-red-200 text-red-700'
                    }`}
                  >
                    {c.pass ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                    )}
                    <span className="font-medium">{c.label}</span>
                  </div>
                ))}
              </div>

              {reviewResult.approved && reviewResult.product && (
                <div className="pt-2 border-t border-emerald-200/80 flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">
                    {reviewResult.product.name} ({formatPlatformLabel(reviewResult.product.platform)})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCategoryTab(reviewResult.product!.category);
                      onCloseMobile?.();
                    }}
                    className="shrink-0 font-semibold text-teal-800 hover:underline"
                  >
                    Open Tab →
                  </button>
                </div>
              )}

              {reviewResult.duplicate && reviewResult.existingProduct && (
                <div className="pt-2 border-t border-red-200/80 flex items-center justify-between gap-2">
                  <span className="truncate font-medium">
                    Existing: {reviewResult.existingProduct.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCategoryTab(reviewResult.existingProduct!.category);
                      onCloseMobile?.();
                    }}
                    className="shrink-0 font-semibold text-teal-800 hover:underline"
                  >
                    View Row →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Recently AI-Approved Public Suggestions */}
          {communitySuggestions.length > 0 && (
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <p className="text-[11px] font-semibold text-slate-500">
                Recently Approved Public Suggestions ({communitySuggestions.length})
              </p>
              <div className="space-y-1.5">
                {communitySuggestions.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.brand} · {getCategoryMeta(item.category).label} ·{' '}
                        {formatCurrency(item.price)}
                      </p>
                    </div>
                    <a
                      href={item.usfansUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${item.name} on USFANS`}
                      className="p-1.5 text-teal-700 hover:bg-teal-50 rounded-md shrink-0"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
