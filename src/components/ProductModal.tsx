import React, { useEffect, useState } from 'react';
import { Link2, Loader2, Sparkles, Upload, X } from 'lucide-react';
import type {
  BrandDecodeResult,
  CategoryTabId,
  ProductItem,
  SourcePlatform,
  TrendStatus,
} from '../types/catalog';
import {
  CATEGORY_TABS,
  buildQcUrl,
  parseMarketplaceLink,
  validateProductDraft,
} from '../utils/catalog';
import { ProductThumbnail } from './ProductThumbnail';

interface ProductModalProps {
  isOpen: boolean;
  editingItem: ProductItem | null;
  defaultCategory: CategoryTabId;
  autoTriggerDecode?: boolean;
  onClose: () => void;
  onSave: (data: Omit<ProductItem, 'id'>, existingId?: string) => void;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  isOpen,
  editingItem,
  defaultCategory,
  autoTriggerDecode = false,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [rawTitle, setRawTitle] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<CategoryTabId>(defaultCategory);
  const [platform, setPlatform] = useState<SourcePlatform>('weidian');
  const [itemId, setItemId] = useState('');
  const [usfansUrl, setUsfansUrl] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [qcUrl, setQcUrl] = useState('');
  const [yupooUrl, setYupooUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadedBase64, setUploadedBase64] = useState('');
  const [uploadedMime, setUploadedMime] = useState('image/jpeg');
  const [price, setPrice] = useState('');
  const [rating, setRating] = useState('4.8');
  const [reviewsCount, setReviewsCount] = useState('120');
  const [monthlySales, setMonthlySales] = useState('500');
  const [trendStatus, setTrendStatus] = useState<TrendStatus>('rising');
  const [trendDeltaPct, setTrendDeltaPct] = useState('20');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Link converter & AI Brand Decoder state
  const [pasteLinkInput, setPasteLinkInput] = useState('');
  const [linkStatus, setLinkStatus] = useState<string | null>(null);
  const [isDecoding, setIsDecoding] = useState(false);
  const [decodeNotice, setDecodeNotice] = useState<string | null>(null);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setLinkStatus(null);
    setDecodeNotice(null);
    setDecodeError(null);
    setPasteLinkInput('');
    setUploadedBase64('');

    if (editingItem) {
      setName(editingItem.name);
      setRawTitle(editingItem.rawTitle || '');
      setBrand(editingItem.brand);
      setCategory(editingItem.category);
      setPlatform(editingItem.platform || 'weidian');
      setItemId(editingItem.itemId || '');
      setUsfansUrl(editingItem.usfansUrl);
      setReferenceUrl(editingItem.referenceUrl);
      setQcUrl(editingItem.qcUrl || buildQcUrl(editingItem.platform || 'weidian', editingItem.itemId));
      setYupooUrl(editingItem.yupooUrl || '');
      setImageUrl(editingItem.imageUrl || '');
      setPrice(String(editingItem.price));
      setRating(String(editingItem.rating));
      setReviewsCount(String(editingItem.reviewsCount));
      setMonthlySales(String(editingItem.monthlySales));
      setTrendStatus(editingItem.trendStatus);
      setTrendDeltaPct(String(editingItem.trendDeltaPct));
      setNotes(editingItem.notes);
    } else {
      setName('');
      setRawTitle('');
      setBrand('');
      setCategory(defaultCategory);
      setPlatform('weidian');
      setItemId('');
      setUsfansUrl('');
      setReferenceUrl('');
      setQcUrl('');
      setYupooUrl('');
      setImageUrl('');
      setPrice('');
      setRating('4.8');
      setReviewsCount('120');
      setMonthlySales('500');
      setTrendStatus('rising');
      setTrendDeltaPct('20');
      setNotes('');
    }
  }, [isOpen, editingItem, defaultCategory]);

  const handleConvertMarketplaceLink = (inputVal: string) => {
    setPasteLinkInput(inputVal);
    const parsed = parseMarketplaceLink(inputVal);
    if (parsed) {
      setPlatform(parsed.platform);
      setItemId(parsed.itemId);
      setUsfansUrl(parsed.usfansUrl);
      setReferenceUrl(parsed.rawUrl);
      setQcUrl(parsed.qcUrl);
      setLinkStatus(
        `Converted ${parsed.platform.toUpperCase()} item #${parsed.itemId} to direct USFANS, marketplace, and FindQC links.`
      );
      setErrors((prev) => {
        const next = { ...prev };
        delete next.usfansUrl;
        delete next.referenceUrl;
        return next;
      });
    } else if (inputVal.trim()) {
      setLinkStatus(
        'Paste a Weidian (weidian.com/item.html?itemID=...), Taobao (item.taobao.com/item.htm?id=...), 1688 (detail.1688.com/offer/...), or USFANS (/product/...) URL.'
      );
    } else {
      setLinkStatus(null);
    }
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setDecodeError('Please select a PNG, JPG, or WebP product image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setUploadedBase64(dataUrl);
      setUploadedMime(file.type || 'image/jpeg');
      setDecodeError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleIdentifyBrandWithAi = async () => {
    setDecodeError(null);
    setDecodeNotice(null);

    const titleToInspect = rawTitle.trim() || name.trim();
    if (!titleToInspect && !imageUrl.trim() && !uploadedBase64) {
      setDecodeError(
        'Enter a disguised listing title (like "pufer america style") or attach a product photo first.'
      );
      return;
    }

    setIsDecoding(true);
    try {
      const res = await fetch('/api/catalog/identify-brand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawTitle: titleToInspect,
          imageUrl: imageUrl.trim(),
          imageBase64: uploadedBase64 || undefined,
          imageMimeType: uploadedMime,
          productUrl: usfansUrl.trim() || referenceUrl.trim() || pasteLinkInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDecodeError(data.error || 'AI brand identification failed.');
        return;
      }

      const decoded = data as BrandDecodeResult;
      if (titleToInspect && titleToInspect.toLowerCase() !== decoded.cleanProductName.toLowerCase()) {
        setRawTitle(titleToInspect);
      }
      setBrand(decoded.identifiedBrand);
      setName(decoded.cleanProductName);
      setCategory(decoded.category);
      if (!price && decoded.estimatedPriceUsd) {
        setPrice(String(decoded.estimatedPriceUsd));
      }
      if (!usfansUrl && decoded.usfansUrl) setUsfansUrl(decoded.usfansUrl);
      if (!referenceUrl && decoded.referenceUrl) setReferenceUrl(decoded.referenceUrl);
      if (!imageUrl && decoded.imageUrl) setImageUrl(decoded.imageUrl);
      if (decoded.platform) setPlatform(decoded.platform);
      setNotes((prev) =>
        prev ? prev : `AI brand decode (${decoded.confidence}): ${decoded.visualClues}`
      );
      setDecodeNotice(
        `Identified as ${decoded.identifiedBrand} — "${decoded.cleanProductName}" (${decoded.confidence} confidence). ${decoded.visualClues}`
      );
    } catch (err) {
      setDecodeError(
        err instanceof Error ? err.message : 'Unable to reach AI brand decoder.'
      );
    } finally {
      setIsDecoding(false);
    }
  };

  useEffect(() => {
    if (isOpen && autoTriggerDecode && editingItem && (editingItem.imageUrl || editingItem.name)) {
      void handleIdentifyBrandWithAi();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, autoTriggerDecode, editingItem?.id]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number.parseFloat(price);
    const numericRating = Number.parseFloat(rating);
    const numericReviews = Number.parseInt(reviewsCount, 10) || 0;
    const numericSales = Number.parseInt(monthlySales, 10);
    const numericDelta = Number.parseInt(trendDeltaPct, 10) || 0;

    // Auto-resolve direct USFANS / marketplace links if user typed a Weidian/1688/Taobao link directly
    const parsedDirect =
      parseMarketplaceLink(usfansUrl) || parseMarketplaceLink(referenceUrl);
    const finalUsfansUrl = parsedDirect ? parsedDirect.usfansUrl : usfansUrl.trim();
    const finalReferenceUrl = parsedDirect ? parsedDirect.rawUrl : referenceUrl.trim();
    const finalPlatform = parsedDirect ? parsedDirect.platform : platform;
    const finalItemId = parsedDirect ? parsedDirect.itemId : itemId;

    const validation = validateProductDraft({
      name,
      brand,
      usfansUrl: finalUsfansUrl,
      referenceUrl: finalReferenceUrl,
      imageUrl: imageUrl.trim(),
      price: numericPrice,
      rating: numericRating,
      monthlySales: numericSales,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    onSave(
      {
        name: name.trim(),
        rawTitle: rawTitle.trim() || undefined,
        brand: brand.trim(),
        category,
        platform: finalPlatform,
        itemId: finalItemId || undefined,
        usfansUrl: finalUsfansUrl,
        referenceUrl: finalReferenceUrl,
        qcUrl: qcUrl.trim() || buildQcUrl(finalPlatform, finalItemId) || 'https://findqc.com/',
        yupooUrl: yupooUrl.trim() || undefined,
        imageUrl: imageUrl.trim(),
        sourceSite: editingItem?.sourceSite || 'Manual / Decoded',
        price: Number(numericPrice.toFixed(2)),
        rating: Number(numericRating.toFixed(1)),
        reviewsCount: Math.max(0, numericReviews),
        monthlySales: Math.max(0, numericSales),
        trendStatus,
        trendDeltaPct: numericDelta,
        notes: notes.trim(),
      },
      editingItem?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="product-modal-title" className="font-display text-base font-bold text-slate-950">
            {editingItem ? 'Edit Product Row' : 'Add USFANS Direct Product Row'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          {/* Quick Direct Link Converter (Weidian / 1688 / Taobao -> USFANS) */}
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <label
              htmlFor="quick-link-paste"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-800"
            >
              <Link2 className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
              <span>Paste Weidian, 1688, Taobao, or USFANS Direct Product Link</span>
            </label>
            <input
              id="quick-link-paste"
              type="url"
              value={pasteLinkInput}
              onChange={(e) => handleConvertMarketplaceLink(e.target.value)}
              placeholder="https://weidian.com/item.html?itemID=7705312373 or https://item.taobao.com/item.htm?id=..."
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
            {linkStatus && <p className="text-xs text-teal-800">{linkStatus}</p>}
          </div>

          {/* Product Photo + AI Brand Decoder Bar */}
          <div className="p-3.5 rounded-lg bg-teal-50/50 border border-teal-200/80 space-y-3">
            <div className="flex items-start gap-3">
              <ProductThumbnail
                src={uploadedBase64 || imageUrl}
                alt={name || 'Product preview'}
                size="md"
              />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="prod-image-url"
                    className="text-xs font-semibold text-slate-800"
                  >
                    Product Image URL (shown right next to links)
                  </label>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer">
                    <Upload className="w-3 h-3" aria-hidden="true" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
                <input
                  id="prod-image-url"
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://si.geilicdn.com/... (paste product image URL)"
                  className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
                {errors.imageUrl && (
                  <p className="text-xs text-red-700" role="alert">
                    {errors.imageUrl}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <p className="text-xs text-slate-600">
                Disguised title (e.g. “pufer america style”)? Let Gemini inspect the photo &amp; rename it to the real brand.
              </p>
              <button
                type="button"
                disabled={isDecoding}
                onClick={() => void handleIdentifyBrandWithAi()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {isDecoding ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{isDecoding ? 'Decoding Brand...' : 'Identify Brand with AI'}</span>
              </button>
            </div>

            {decodeNotice && (
              <p role="status" className="text-xs text-teal-900 bg-white/80 border border-teal-200 rounded-md px-2.5 py-1.5">
                {decodeNotice}
              </p>
            )}
            {decodeError && (
              <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
                {decodeError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prod-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Clean Product Name *
              </label>
              <input
                id="prod-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Moncler Maya Puffer Jacket"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
              />
              {errors.name && (
                <p className="mt-1 text-xs text-red-700" role="alert">
                  {errors.name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="prod-brand" className="block text-xs font-semibold text-slate-700 mb-1">
                Real Brand *
              </label>
              <input
                id="prod-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Moncler, The North Face, Nike"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
              />
              {errors.brand && (
                <p className="mt-1 text-xs text-red-700" role="alert">
                  {errors.brand}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prod-category" className="block text-xs font-semibold text-slate-700 mb-1">
                Category Tab *
              </label>
              <select
                id="prod-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryTabId)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-600"
              >
                {CATEGORY_TABS.map((tab) => (
                  <option key={tab.id} value={tab.id}>
                    {tab.label} ({tab.group})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prod-platform" className="block text-xs font-semibold text-slate-700 mb-1">
                Marketplace
              </label>
              <select
                id="prod-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SourcePlatform)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-600"
              >
                <option value="weidian">Weidian</option>
                <option value="taobao">Taobao</option>
                <option value="1688">1688</option>
                <option value="other">Direct / Other</option>
              </select>
            </div>

            <div>
              <label htmlFor="prod-trend" className="block text-xs font-semibold text-slate-700 mb-1">
                Trend Status
              </label>
              <select
                id="prod-trend"
                value={trendStatus}
                onChange={(e) => setTrendStatus(e.target.value as TrendStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-600"
              >
                <option value="top-trending">Top Trending</option>
                <option value="rising">Rising</option>
                <option value="steady">Steady</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prod-usfans-url" className="block text-xs font-semibold text-slate-700 mb-1">
                Direct USFANS Product Link *
              </label>
              <input
                id="prod-usfans-url"
                type="url"
                value={usfansUrl}
                onChange={(e) => setUsfansUrl(e.target.value)}
                placeholder="https://www.usfans.com/product/3/7705312373"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
              />
              {errors.usfansUrl && (
                <p className="mt-1 text-xs text-red-700" role="alert">
                  {errors.usfansUrl}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="prod-ref-url" className="block text-xs font-semibold text-slate-700 mb-1">
                Weidian / 1688 / Taobao Link
              </label>
              <input
                id="prod-ref-url"
                type="url"
                value={referenceUrl}
                onChange={(e) => setReferenceUrl(e.target.value)}
                placeholder="https://weidian.com/item.html?itemID=..."
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
              />
              {errors.referenceUrl && (
                <p className="mt-1 text-xs text-red-700" role="alert">
                  {errors.referenceUrl}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prod-qc-url" className="block text-xs font-semibold text-slate-700 mb-1">
                QC Photos Link (FindQC)
              </label>
              <input
                id="prod-qc-url"
                type="url"
                value={qcUrl}
                onChange={(e) => setQcUrl(e.target.value)}
                placeholder="https://findqc.com/detail/WD/7783113392 (auto-generated)"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="prod-yupoo-url" className="block text-xs font-semibold text-slate-700 mb-1">
                Seller Yupoo QC Album (optional)
              </label>
              <input
                id="prod-yupoo-url"
                type="url"
                value={yupooUrl}
                onChange={(e) => setYupooUrl(e.target.value)}
                placeholder="https://mvt-shop01.x.yupoo.com/albums/..."
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label htmlFor="prod-price" className="block text-xs font-semibold text-slate-700 mb-1">
                Price (USD) *
              </label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                min="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="64.26"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
              {errors.price && (
                <p className="mt-1 text-xs text-red-700" role="alert">
                  {errors.price}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="prod-rating" className="block text-xs font-semibold text-slate-700 mb-1">
                Rating (0–5) *
              </label>
              <input
                id="prod-rating"
                type="number"
                step="0.1"
                min="0"
                max="5"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
              {errors.rating && (
                <p className="mt-1 text-xs text-red-700" role="alert">
                  {errors.rating}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="prod-sales" className="block text-xs font-semibold text-slate-700 mb-1">
                Monthly Sales *
              </label>
              <input
                id="prod-sales"
                type="number"
                step="1"
                min="0"
                value={monthlySales}
                onChange={(e) => setMonthlySales(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
              {errors.monthlySales && (
                <p className="mt-1 text-xs text-red-700" role="alert">
                  {errors.monthlySales}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="prod-delta" className="block text-xs font-semibold text-slate-700 mb-1">
                Trend Delta (%)
              </label>
              <input
                id="prod-delta"
                type="number"
                step="1"
                value={trendDeltaPct}
                onChange={(e) => setTrendDeltaPct(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prod-raw-title" className="block text-xs font-semibold text-slate-700 mb-1">
                Original Listing Title (optional)
              </label>
              <input
                id="prod-raw-title"
                type="text"
                value={rawTitle}
                onChange={(e) => setRawTitle(e.target.value)}
                placeholder="e.g. pufer america style"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="prod-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                Notes / Batch / QC Details
              </label>
              <input
                id="prod-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Seller batch, sizing notes, or QC highlights"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
            >
              {editingItem ? 'Save Changes' : 'Add to Spreadsheet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
