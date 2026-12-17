import React from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Pencil,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import type { CategoryTabId, ProductItem } from '../types/catalog';
import {
  VERIFIED_YUPOO_SELLERS,
  computeBestSellers,
  computeCatalogKpis,
  formatCurrency,
  formatPlatformLabel,
  formatShortUrl,
  getCategoryMeta,
  getProductQcUrl,
} from '../utils/catalog';
import { ProductThumbnail } from './ProductThumbnail';

interface BestSellersViewProps {
  products: ProductItem[];
  onSelectCategoryTab: (tabId: CategoryTabId) => void;
  onOpenDictionary: () => void;
  onSuggestClothing: () => void;
  onEditProduct: (item: ProductItem) => void;
}

export const BestSellersView: React.FC<BestSellersViewProps> = ({
  products,
  onSelectCategoryTab,
  onOpenDictionary,
  onSuggestClothing,
  onEditProduct,
}) => {
  const kpis = computeCatalogKpis(products);
  const yupooQcCount = products.filter((p) => Boolean(p.yupooUrl)).length;
  const bestSellers = computeBestSellers(products, 20);

  return (
    <div className="space-y-6">
      {/* Quiet Tabular KPI Strip */}
      <section
        aria-label="Catalog summary metrics"
        className="bg-slate-200 border border-slate-200 rounded-xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px"
      >
        <div className="bg-white p-4 sm:p-5">
          <p className="text-xs text-slate-500">Public Catalog</p>
          <p
            data-testid="kpi-total-products"
            className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums"
          >
            {kpis.totalProducts.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.uniqueBrands.toLocaleString()} brands · {kpis.furnitureCount} furniture
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5">
          <p className="text-xs text-slate-500">Direct Links &amp; Quality Check</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            100%
            <span className="text-xs font-normal text-emerald-700"> QC Linked</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {yupooQcCount.toLocaleString()} Yupoo QC · {kpis.platformCounts.weidian.toLocaleString()} WD
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5">
          <p className="text-xs text-slate-500">Average Rating &amp; Price</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            {kpis.avgRating.toFixed(2)}
            <span className="text-sm font-normal text-slate-400"> / 5.0</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Avg {formatCurrency(kpis.avgPrice)} · {(kpis.totalMonthlySales / 1000).toFixed(0)}k+ sold/mo
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs text-slate-500">Quick Tools</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">A–Z Index &amp; Suggestions</p>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenDictionary}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 hover:underline"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>A–Z Dictionary</span>
            </button>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={onSuggestClothing}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-teal-800 hover:underline"
            >
              <Sparkles className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
              <span>Suggest Item</span>
            </button>
          </div>
        </div>
      </section>

      {/* Verified Yupoo QC Seller Directory */}
      <section aria-labelledby="yupoo-sellers-heading" className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2
              id="yupoo-sellers-heading"
              className="font-display text-sm font-bold text-slate-950 flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>Verified Yupoo QC Sellers</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Direct luxury clothing and trendy footwear albums integrated into this public catalog.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {VERIFIED_YUPOO_SELLERS.map((seller) => (
            <a
              key={seller.id}
              href={seller.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group p-3 rounded-lg border border-slate-200 hover:border-teal-300 hover:bg-teal-50/30 transition-colors flex flex-col justify-between gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 group-hover:text-teal-800 truncate">
                  {seller.name}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-700 shrink-0" aria-hidden="true" />
              </div>
              <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                {seller.highlights}
              </p>
              {seller.password && (
                <p className="text-[11px] font-mono font-semibold text-teal-800">
                  Password: {seller.password}
                </p>
              )}
            </a>
          ))}
        </div>
      </section>

      {/* Best-Selling Products Ranked Spreadsheet Table */}
      <section aria-labelledby="bestsellers-heading">
        <div className="mb-3">
          <h2
            id="bestsellers-heading"
            className="font-display text-lg font-bold text-slate-950"
          >
            Best-Selling Branded Products Across All Tabs
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Top-performing luxury clothing, trendy footwear, accessories, and furniture ranked by monthly sales with photos right beside USFANS, source, and FindQC links.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th scope="col" className="py-3 pl-4 pr-2 w-12 font-mono">
                    Rank
                  </th>
                  <th scope="col" className="py-3 px-2.5">
                    Brand &amp; Product
                  </th>
                  <th scope="col" className="py-3 px-2 text-center w-16">
                    Photo
                  </th>
                  <th scope="col" className="py-3 px-2.5">
                    USFANS Product Link
                  </th>
                  <th scope="col" className="py-3 px-2.5">
                    Weidian / 1688 / Taobao
                  </th>
                  <th scope="col" className="py-3 px-2.5">
                    QC Photos
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right">
                    Price
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right">
                    Rating
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right">
                    Sales/mo
                  </th>
                  <th scope="col" className="py-3 pl-2 pr-4 text-right w-14">
                    Edit
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {bestSellers.map((item, idx) => {
                  const cat = getCategoryMeta(item.category);
                  return (
                    <tr
                      key={item.id}
                      className="bg-white transition-colors hover:bg-slate-50/90"
                    >
                      <td className="py-2 pl-4 pr-2 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        #{idx + 1}
                      </td>
                      <td className="py-2 px-2.5">
                        <div className="font-medium text-slate-950 leading-snug">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <button
                            type="button"
                            onClick={() => onSelectCategoryTab(item.category)}
                            className="hover:text-teal-700 underline-offset-2 hover:underline"
                          >
                            {cat.label}
                          </button>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-slate-700">{item.brand}</span>
                        </div>
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        <div className="flex justify-center">
                          <ProductThumbnail src={item.imageUrl} alt={item.name} size="sm" />
                        </div>
                      </td>
                      <td className="py-2 px-2.5 font-mono text-xs">
                        <a
                          href={item.usfansUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 hover:underline max-w-[170px] truncate"
                          title={item.usfansUrl}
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
                            className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-950 hover:underline max-w-[150px] truncate"
                            title={item.referenceUrl}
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
                      <td className="py-2 px-2.5 text-right font-mono text-sm font-medium text-slate-900 tabular-nums">
                        {formatCurrency(item.price)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono text-xs text-slate-800 tabular-nums">
                        <span className="inline-flex items-center justify-end gap-1 font-medium">
                          <Star
                            className="w-3.5 h-3.5 text-amber-500 fill-amber-500"
                            aria-hidden="true"
                          />
                          {item.rating.toFixed(1)}
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono text-sm font-semibold text-slate-950 tabular-nums">
                        {item.monthlySales.toLocaleString()}
                      </td>
                      <td className="py-2 pl-2 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() => onEditProduct(item)}
                          aria-label={`Edit ${item.name}`}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
