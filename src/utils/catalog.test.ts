import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyCatalogDelta,
  buildAlphabeticalDictionary,
  buildCsvContent,
  buildQcUrl,
  computeBestSellers,
  computeCatalogKpis,
  computeTopTrending,
  extractJsonFromModelOutput,
  extractSpreadsheetIdFromInput,
  filterAndSortProducts,
  getAlphabetBucket,
  getProductQcUrl,
  getTopBrands,
  hydrateCompactCatalog,
  isSearchPlaceholderUrl,
  paginateItems,
  parseMarketplaceLink,
  parseSheetRowsToProducts,
  preValidateSuggestionInput,
  productsToSheetValues,
  searchCatalogProducts,
  validateProductDraft,
} from './catalog';
import { SEED_USFANS_CATALOG } from '../data/seedCatalog';
import type { CompactCatalogRow } from '../types/catalog';

test('parseMarketplaceLink converts Weidian, Taobao, 1688, and USFANS links and builds FindQC URLs', () => {
  const wd = parseMarketplaceLink('https://weidian.com/item.html?itemID=7705353841');
  assert.deepEqual(wd, {
    platform: 'weidian',
    itemId: '7705353841',
    usfansUrl: 'https://www.usfans.com/product/3/7705353841',
    rawUrl: 'https://weidian.com/item.html?itemID=7705353841',
    qcUrl: 'https://findqc.com/detail/WD/7705353841',
  });

  const tb = parseMarketplaceLink('https://item.taobao.com/item.htm?id=730826205884');
  assert.deepEqual(tb, {
    platform: 'taobao',
    itemId: '730826205884',
    usfansUrl: 'https://www.usfans.com/product/2/730826205884',
    rawUrl: 'https://item.taobao.com/item.htm?id=730826205884',
    qcUrl: 'https://findqc.com/detail/TB/730826205884',
  });

  const ali = parseMarketplaceLink('https://detail.1688.com/offer/988049364002.html');
  assert.deepEqual(ali, {
    platform: '1688',
    itemId: '988049364002',
    usfansUrl: 'https://www.usfans.com/product/1/988049364002',
    rawUrl: 'https://detail.1688.com/offer/988049364002.html',
    qcUrl: 'https://findqc.com/detail/1688/988049364002',
  });

  const fromUsfans = parseMarketplaceLink('https://www.usfans.com/product/2/730826205884?ref=ABC');
  assert.equal(fromUsfans?.platform, 'taobao');
  assert.equal(fromUsfans?.rawUrl, 'https://item.taobao.com/item.htm?id=730826205884');
  assert.equal(fromUsfans?.qcUrl, 'https://findqc.com/detail/TB/730826205884');
  assert.equal(buildQcUrl('weidian', '7783113392'), 'https://findqc.com/detail/WD/7783113392');
});

test('bundled catalog has >5000 luxury items, zero Zara, trendy-only footwear, Yupoo sellers, and 100% QC links', () => {
  const catalogPath = path.resolve(process.cwd(), 'public/usfans-catalog.json');
  const raw = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as CompactCatalogRow[];
  const hydrated = hydrateCompactCatalog(raw);

  assert.ok(hydrated.length > 5000, `Expected >5000 products, got ${hydrated.length}`);
  assert.ok(hydrated.every((p) => !isSearchPlaceholderUrl(p.usfansUrl)));

  // 100% QC photo links
  assert.ok(
    hydrated.every((p) => getProductQcUrl(p).startsWith('https://findqc.com/detail/')),
    'Every catalog item must have a valid FindQC photo link'
  );

  // Zero Zara fast-fashion branding
  const zaraItems = hydrated.filter(
    (p) => p.brand.toLowerCase().includes('zara') || p.name.toLowerCase().includes('zara')
  );
  assert.equal(zaraItems.length, 0, 'Catalog must contain zero Zara items');

  // Luxury & streetwear brands present
  for (const requiredBrand of ['Ralph Lauren', 'Maison Margiela', 'Stüssy', 'Nike', 'Jordan', 'Chrome Hearts', 'Moncler']) {
    assert.ok(
      hydrated.some((p) => p.brand === requiredBrand),
      `Expected luxury/streetwear brand ${requiredBrand} in catalog`
    );
  }

  // Verified Yupoo QC sellers represented
  const yupooItems = hydrated.filter((p) => Boolean(p.yupooUrl));
  assert.ok(yupooItems.length >= 400, `Expected >=400 Yupoo QC items, got ${yupooItems.length}`);
  for (const seller of ['MVT-Shop01', 'WWTOP (wwfake100)', 'YOLO66', 'TopPoloX', 'HuskyReps', 'Taurus (deateath)', 'AAAAJersey']) {
    assert.ok(
      hydrated.some((p) => p.sourceSite === seller),
      `Expected verified Yupoo seller ${seller} in catalog`
    );
  }

  // Curated trendy footwear only — zero non-trendy dress shoes
  const shoes = hydrated.filter((p) => p.category === 'footwear');
  assert.ok(shoes.length >= 250, `Expected >=250 curated trendy shoes, got ${shoes.length}`);
  const bannedShoes = shoes.filter((p) =>
    /\b(loro piana|brunello cucinelli|bally|hugo boss|ferragamo|loafer|moccasin)\b/i.test(
      `${p.brand} ${p.name}`
    )
  );
  assert.equal(bannedShoes.length, 0, 'Footwear must exclude non-trendy luxury dress shoes');
  assert.ok(shoes.some((p) => p.brand === 'Maison Margiela'));
  assert.ok(shoes.some((p) => p.brand === 'Jordan'));
  assert.ok(shoes.some((p) => p.brand === 'Nike'));
  assert.ok(shoes.some((p) => p.brand === 'ASICS'));

  const topBrands = getTopBrands(hydrated, 10);
  assert.equal(topBrands.length, 10);
  assert.ok(topBrands[0].count >= topBrands[1].count);
});

test('filterAndSortProducts filters by furniture, platform, seller, Yupoo QC, and sorts cleanly', () => {
  const furn = filterAndSortProducts(SEED_USFANS_CATALOG, {
    category: 'furniture',
    sortField: 'price',
    sortDirection: 'asc',
  });
  assert.ok(furn.length >= 3);
  assert.ok(furn.every((p) => p.category === 'furniture'));
  for (let i = 1; i < furn.length; i++) {
    assert.ok(furn[i].price >= furn[i - 1].price);
  }

  const onlyYupoo = filterAndSortProducts(SEED_USFANS_CATALOG, {
    yupooOnly: true,
    sortField: 'monthlySales',
    sortDirection: 'desc',
  });
  assert.ok(onlyYupoo.length >= 5);
  assert.ok(onlyYupoo.every((p) => Boolean(p.yupooUrl)));

  const mvtOnly = filterAndSortProducts(SEED_USFANS_CATALOG, {
    seller: 'MVT-Shop01',
    sortField: 'monthlySales',
    sortDirection: 'desc',
  });
  assert.ok(mvtOnly.length >= 1);
  assert.ok(mvtOnly.every((p) => p.sourceSite === 'MVT-Shop01'));
});

test('applyCatalogDelta merges user additions, edits, and deletions on top of base catalog', () => {
  const merged = applyCatalogDelta(SEED_USFANS_CATALOG, {
    added: [
      {
        ...SEED_USFANS_CATALOG[0],
        id: 'custom-1',
        name: 'Moncler Maya Puffer',
        brand: 'Moncler',
      },
    ],
    edited: {
      [SEED_USFANS_CATALOG[0].id]: { price: 99.99 },
    },
    deletedIds: [SEED_USFANS_CATALOG[1].id],
  });

  assert.equal(merged[0].id, 'custom-1');
  assert.equal(merged.find((p) => p.id === SEED_USFANS_CATALOG[0].id)?.price, 99.99);
  assert.equal(merged.find((p) => p.id === SEED_USFANS_CATALOG[1].id), undefined);
});

test('paginateItems slices accurately and clamps out-of-range pages', () => {
  const list = Array.from({ length: 125 }, (_, i) => i + 1);
  const p2 = paginateItems(list, 2, 50);
  assert.equal(p2.slice.length, 50);
  assert.equal(p2.slice[0], 51);
  assert.equal(p2.totalPages, 3);

  const p99 = paginateItems(list, 99, 50);
  assert.equal(p99.page, 3);
  assert.equal(p99.slice.length, 25);
});

test('computeBestSellers, computeTopTrending, and computeCatalogKpis aggregate accurately', () => {
  const best = computeBestSellers(SEED_USFANS_CATALOG, 5);
  assert.equal(best.length, 5);
  for (let i = 1; i < best.length; i++) {
    assert.ok(best[i - 1].monthlySales >= best[i].monthlySales);
  }

  const trending = computeTopTrending(SEED_USFANS_CATALOG, 5);
  assert.equal(trending.length, 5);
  assert.equal(trending[0].trendStatus, 'top-trending');
  assert.ok(trending[0].trendDeltaPct >= trending[1].trendDeltaPct);

  const kpis = computeCatalogKpis(SEED_USFANS_CATALOG);
  assert.equal(kpis.totalProducts, SEED_USFANS_CATALOG.length);
  assert.ok(kpis.uniqueBrands >= 6);
  assert.equal(kpis.furnitureCount, 3);
});

test('validateProductDraft rejects search URLs, missing name, and out-of-range rating', () => {
  const bad = validateProductDraft({
    name: '',
    brand: '',
    usfansUrl: 'https://www.usfans.com/search?keyword=north+face',
    referenceUrl: 'ftp://invalid',
    price: -5,
    rating: 6.2,
    monthlySales: -10,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.name);
  assert.ok(bad.errors.brand);
  assert.ok(bad.errors.usfansUrl.includes('direct product link'));
  assert.ok(bad.errors.referenceUrl);
  assert.ok(bad.errors.price);
  assert.ok(bad.errors.rating);
  assert.ok(bad.errors.monthlySales);

  const good = validateProductDraft({
    name: 'Maison Margiela GAT',
    brand: 'Maison Margiela',
    usfansUrl: 'https://www.usfans.com/product/2/1080234163325',
    referenceUrl: 'https://item.taobao.com/item.htm?id=1080234163325',
    imageUrl: '/api/img-proxy?url=https%3A%2F%2Fphoto.yupoo.com%2Fmvt-shop01%2Fsample.jpg',
    price: 62.8,
    rating: 4.9,
    monthlySales: 400,
  });
  assert.equal(good.valid, true);
});

test('Google Sheets serialization and parsing round-trip preserves QC Photos, Yupoo, images, and direct links', () => {
  const sample = SEED_USFANS_CATALOG.slice(0, 3);
  const values = productsToSheetValues(sample);
  assert.equal(values[0][3], 'Platform');
  assert.equal(values[0][4], 'Image URL');
  assert.equal(values[0][5], 'USFANS Link');
  assert.equal(values[0][6], 'Source Link');
  assert.equal(values[0][7], 'QC Photos Link');
  assert.equal(values[0][8], 'Seller Yupoo');

  const stringRows = values.map((row) => row.map((c) => String(c)));
  const parsed = parseSheetRowsToProducts(stringRows, 'footwear');
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].name, sample[0].name);
  assert.equal(parsed[0].platform, sample[0].platform);
  assert.equal(parsed[0].imageUrl, sample[0].imageUrl);
  assert.equal(parsed[0].usfansUrl, sample[0].usfansUrl);
  assert.equal(parsed[0].referenceUrl, sample[0].referenceUrl);
  assert.equal(parsed[0].qcUrl, sample[0].qcUrl);
  assert.equal(parsed[0].yupooUrl, sample[0].yupooUrl);

  const csv = buildCsvContent(sample.slice(0, 1));
  assert.ok(csv.includes('Platform,Image URL,USFANS Link,Source Link,QC Photos Link,Seller Yupoo,Price (USD),Rating'));
  assert.equal(
    extractSpreadsheetIdFromInput(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  const parsedJson = extractJsonFromModelOutput<{ ok: boolean }>('```json\n{"ok":true}\n```');
  assert.equal(parsedJson?.ok, true);
});

test('buildAlphabeticalDictionary orders items A-Z, Z-A, and filters cleanly by letter and mode', () => {
  assert.equal(getAlphabetBucket('Stüssy Hoodie'), 'S');
  assert.equal(getAlphabetBucket('1996 Nuptse Jacket'), '#');

  const byName = buildAlphabeticalDictionary(SEED_USFANS_CATALOG, {
    mode: 'name',
    direction: 'asc',
  });
  assert.equal(byName.items.length, SEED_USFANS_CATALOG.length);
  for (let i = 1; i < byName.items.length; i++) {
    assert.ok(
      byName.items[i - 1].name.localeCompare(byName.items[i].name, 'en', { sensitivity: 'base' }) <= 0
    );
  }

  const byBrandM = buildAlphabeticalDictionary(SEED_USFANS_CATALOG, {
    mode: 'brand',
    letter: 'M',
    direction: 'asc',
  });
  assert.ok(byBrandM.items.length >= 1);
  assert.ok(byBrandM.items.every((p) => getAlphabetBucket(p.brand) === 'M'));

  const reverseOrder = buildAlphabeticalDictionary(SEED_USFANS_CATALOG, {
    mode: 'name',
    direction: 'desc',
  });
  assert.ok(
    reverseOrder.items[0].name.localeCompare(reverseOrder.items[reverseOrder.items.length - 1].name, 'en', {
      sensitivity: 'base',
    }) >= 0
  );
});

test('searchCatalogProducts handles natural-language stock questions, price filters, and non-existent brands', () => {
  const catalogPath = path.resolve(process.cwd(), 'public/usfans-catalog.json');
  const raw = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as CompactCatalogRow[];
  const hydrated = hydrateCompactCatalog(raw);

  const margiela = searchCatalogProducts(hydrated, 'Do you have Maison Margiela GAT?');
  assert.ok(margiela.totalMatches >= 10, `Expected >=10 Margiela GAT matches, got ${margiela.totalMatches}`);
  assert.ok(margiela.matches[0].brand === 'Maison Margiela');

  const budgetJordan = searchCatalogProducts(hydrated, 'Jordan 4 under $70');
  assert.ok(budgetJordan.totalMatches >= 1);
  assert.equal(budgetJordan.extractedMaxPrice, 70);
  assert.ok(budgetJordan.matches.every((p) => p.price <= 70));

  const zara = searchCatalogProducts(hydrated, 'Do you have Zara jackets?');
  assert.equal(zara.totalMatches, 0, 'Zara query should return zero matches');
});

test('preValidateSuggestionInput enforces direct shopping links and luxury/streetwear standards', () => {
  const badSearch = preValidateSuggestionInput({
    name: 'Nike Tech Fleece',
    link: 'https://www.usfans.com/search?keyword=nike',
  });
  assert.equal(badSearch.ok, false);
  assert.equal(badSearch.linkValid, false);

  const badDomain = preValidateSuggestionInput({
    name: 'Ralph Lauren Polo',
    link: 'https://example.com/random-page',
  });
  assert.equal(badDomain.ok, false);
  assert.equal(badDomain.linkValid, false);

  const badZara = preValidateSuggestionInput({
    name: 'Zara Oversized Coat',
    link: 'https://weidian.com/item.html?itemID=7705353841',
  });
  assert.equal(badZara.ok, false);
  assert.equal(badZara.brandStandardMet, false);

  const badLoafer = preValidateSuggestionInput({
    name: 'Loro Piana Summer Walk Loafer',
    link: 'https://weidian.com/item.html?itemID=7705353841',
  });
  assert.equal(badLoafer.ok, false);
  assert.equal(badLoafer.brandStandardMet, false);

  const goodWeidian = preValidateSuggestionInput({
    name: 'Stone Island Soft Shell-R Jacket',
    link: 'https://weidian.com/item.html?itemID=7890123456',
  });
  assert.equal(goodWeidian.ok, true);
  assert.equal(goodWeidian.parsedLink?.platform, 'weidian');
  assert.equal(goodWeidian.parsedLink?.qcUrl, 'https://findqc.com/detail/WD/7890123456');

  const goodYupoo = preValidateSuggestionInput({
    name: 'Maison Margiela GAT Grey',
    link: 'https://mvt-shop01.x.yupoo.com/albums/215678901?uid=1',
  });
  assert.equal(goodYupoo.ok, true);
  assert.equal(goodYupoo.isYupooAlbum, true);
});

