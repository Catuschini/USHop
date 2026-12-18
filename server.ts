import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import type { GoogleGenAI } from '@google/genai';
import {
  CATEGORY_TABS,
  VERIFIED_YUPOO_SELLERS,
  buildQcUrl,
  extractJsonFromModelOutput,
  formatPlatformLabel,
  getCategoryMeta,
  getTopBrands,
  hydrateCompactCatalog,
  normalizeCategoryFromLabel,
  parseMarketplaceLink,
  preValidateSuggestionInput,
  searchCatalogProducts,
} from './src/utils/catalog.ts';
import { cleanProductTitleAndBrand } from './src/utils/productTitle.ts';
import type {
  CategoryTabId,
  CompactCatalogRow,
  ParsedMarketplaceLink,
  ProductItem,
  SuggestionReviewResult,
} from './src/types/catalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SUGGESTIONS_DATA_DIR = path.resolve(__dirname, 'data');
const SUGGESTIONS_FILE_PATH = path.resolve(SUGGESTIONS_DATA_DIR, 'community-suggestions.json');
const FALLBACK_SUGGESTIONS_FILE_PATH = path.join(os.tmpdir(), 'usfans-community-suggestions.json');

let cachedBaseProducts: ProductItem[] | null = null;
function loadBaseCatalogProducts(): ProductItem[] {
  if (cachedBaseProducts) return cachedBaseProducts;
  const candidatePaths = [
    path.resolve(__dirname, 'public/usfans-catalog.json'),
    path.resolve(__dirname, 'dist/usfans-catalog.json'),
  ];
  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as CompactCatalogRow[];
        cachedBaseProducts = hydrateCompactCatalog(raw);
        return cachedBaseProducts;
      }
    } catch (err) {
      console.warn(`Could not preload server catalog index from ${filePath}:`, err);
    }
  }
  return [];
}

let memorySuggestionsCache: ProductItem[] | null = null;

function loadCommunitySuggestions(): ProductItem[] {
  for (const filePath of [SUGGESTIONS_FILE_PATH, FALLBACK_SUGGESTIONS_FILE_PATH]) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (Array.isArray(raw)) {
          memorySuggestionsCache = raw as ProductItem[];
          return memorySuggestionsCache;
        }
      }
    } catch (err) {
      console.warn(`Could not load community suggestions from ${filePath}:`, err);
    }
  }
  return memorySuggestionsCache ?? [];
}

function saveCommunitySuggestion(item: ProductItem): ProductItem[] {
  const existing = loadCommunitySuggestions();
  const updated = [item, ...existing.filter((p) => p.id !== item.id)];
  memorySuggestionsCache = updated;
  try {
    if (!fs.existsSync(SUGGESTIONS_DATA_DIR)) {
      fs.mkdirSync(SUGGESTIONS_DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SUGGESTIONS_FILE_PATH, JSON.stringify(updated, null, 2), 'utf8');
  } catch (err) {
    console.warn('Could not write to data/ directory, falling back to tmpdir:', err);
    try {
      fs.writeFileSync(FALLBACK_SUGGESTIONS_FILE_PATH, JSON.stringify(updated, null, 2), 'utf8');
    } catch (tmpErr) {
      console.error('Could not persist community suggestion to tmpdir:', tmpErr);
    }
  }
  return updated;
}

function getAllPublicProducts(): ProductItem[] {
  const community = loadCommunitySuggestions();
  const base = loadBaseCatalogProducts();
  if (community.length === 0) return base;
  const communityIds = new Set(community.map((p) => p.id));
  return [...community, ...base.filter((p) => !communityIds.has(p.id))];
}

function isSafeExternalImageUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host === '::1' ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function getAiClient(): Promise<GoogleGenAI> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check or select an API key in Settings > Secrets.'
    );
  }
  const { GoogleGenAI: GoogleGenAICtor } = await import('@google/genai');
  return new GoogleGenAICtor({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function formatGeminiError(err: unknown): {
  status: number;
  message: string;
} {
  const msg = err instanceof Error ? err.message : String(err);
  const statusMatch = msg.match(/\b(400|401|403|404|429|500|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'Gemini API access was denied or the key is invalid. Please check your API key in Settings > Secrets.',
    };
  }
  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
    return {
      status: 429,
      message:
        'AI request rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: msg || 'Unexpected AI service error.',
  };
}

/**
 * Resolves k.youshop10.com Weidian shortlinks and scrapes embedded Weidian/Taobao/1688 links
 * + cover image from allowlisted *.yupoo.com album URLs.
 */
async function resolveSubmittedShoppingLink(rawLink: string): Promise<{
  parsed: ParsedMarketplaceLink | null;
  yupooUrl?: string;
  imageUrl?: string;
  pageTitle?: string;
  reachable: boolean;
}> {
  const direct = parseMarketplaceLink(rawLink);
  if (direct) {
    return { parsed: direct, reachable: true };
  }

  let u: URL;
  try {
    u = new URL(rawLink);
  } catch {
    return { parsed: null, reachable: false };
  }

  const host = u.hostname.toLowerCase();

  // 1. Weidian shortener (k.youshop10.com)
  if (host === 'k.youshop10.com') {
    try {
      const resp = await fetch(u.toString(), {
        redirect: 'manual',
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(7000),
      });
      const loc = resp.headers.get('location') || '';
      const parsedLoc = parseMarketplaceLink(loc);
      if (parsedLoc) {
        return { parsed: parsedLoc, reachable: true };
      }
      if (resp.ok) {
        const html = await resp.text();
        const itemIdM = html.match(/itemID=(\d{6,})/i);
        if (itemIdM) {
          return {
            parsed: parseMarketplaceLink(`https://weidian.com/item.html?itemID=${itemIdM[1]}`),
            reachable: true,
          };
        }
      }
    } catch {
      return { parsed: null, reachable: false };
    }
  }

  // 2. Yupoo album (*.yupoo.com/albums/<id>)
  if (host.endsWith('.yupoo.com') && /\/albums\/\d+/.test(u.pathname)) {
    try {
      const resp = await fetch(u.toString(), {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        return { parsed: null, yupooUrl: u.toString(), reachable: resp.status === 403 || resp.status === 567 };
      }
      const html = await resp.text();
      const titleM = html.match(/<title>([^<]+)<\/title>/i);
      const pageTitle = titleM ? titleM[1].replace(/\|.*$/, '').trim() : undefined;

      const imgM =
        html.match(/https?:\/\/photo\.yupoo\.com\/[^"'\s)]+\.(?:jpg|jpeg|png|webp)/i) ||
        html.match(/\/\/photo\.yupoo\.com\/[^"'\s)]+\.(?:jpg|jpeg|png|webp)/i);
      let imageUrl = '';
      if (imgM) {
        const absImg = imgM[0].startsWith('http') ? imgM[0] : `https:${imgM[0]}`;
        imageUrl = `/api/img-proxy?url=${encodeURIComponent(absImg)}`;
      }

      // Look for direct Weidian/Taobao/1688 links embedded inside the album description
      const directUrlMatch = html.match(
        /https?:\/\/(?:weidian\.com\/item\.html\?[^"'\s<]*itemID=\d{6,}|item\.taobao\.com\/item\.htm\?[^"'\s<]*id=\d{6,}|detail\.1688\.com\/offer\/\d{6,}\.html|www\.usfans\.com\/product\/[123]\/\d{6,})/i
      );
      if (directUrlMatch) {
        const parsed = parseMarketplaceLink(directUrlMatch[0]);
        if (parsed) {
          return { parsed, yupooUrl: u.toString(), imageUrl, pageTitle, reachable: true };
        }
      }

      // Check for k.youshop10.com inside the Yupoo album
      const shortMatch = html.match(/https?:\/\/k\.youshop10\.com\/[A-Za-z0-9_-]+/);
      if (shortMatch) {
        const shortResp = await fetch(shortMatch[0], {
          redirect: 'manual',
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(6000),
        });
        const loc = shortResp.headers.get('location') || '';
        const parsedLoc = parseMarketplaceLink(loc);
        if (parsedLoc) {
          return { parsed: parsedLoc, yupooUrl: u.toString(), imageUrl, pageTitle, reachable: true };
        }
      }

      return { parsed: null, yupooUrl: u.toString(), imageUrl, pageTitle, reachable: true };
    } catch {
      return { parsed: null, yupooUrl: u.toString(), reachable: false };
    }
  }

  return { parsed: null, reachable: false };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    const all = getAllPublicProducts();
    res.json({
      ok: true,
      catalogCount: all.length,
      communitySuggestionsCount: loadCommunitySuggestions().length,
    });
  });

  // Public community suggestions list (shared across all visitors)
  app.get('/api/suggestions', (_req, res) => {
    res.json({
      items: loadCommunitySuggestions(),
    });
  });

  // Safe image proxy strictly allowlisted to photo.yupoo.com
  app.get('/api/img-proxy', async (req, res) => {
    try {
      const rawUrl = String(req.query.url ?? '').trim();
      if (!rawUrl) return res.status(400).end();
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        return res.status(400).end();
      }
      if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'photo.yupoo.com') {
        return res.status(403).end();
      }
      const upstream = await fetch(parsed.toString(), {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://x.yupoo.com/',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!upstream.ok) {
        return res.status(upstream.status).end();
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.toLowerCase().startsWith('image/')) {
        return res.status(415).end();
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  // Safe Yupoo album photo extractor for the interactive FindQC Folder Vault
  const qcPhotosCache = new Map<string, { photos: string[]; expiresAt: number }>();
  app.get('/api/qc-photos', async (req, res) => {
    try {
      const yupooUrl = String(req.query.yupooUrl ?? '').trim();
      if (!yupooUrl) return res.json({ photos: [] });

      let parsed: URL;
      try {
        parsed = new URL(yupooUrl);
      } catch {
        return res.json({ photos: [] });
      }

      const host = parsed.hostname.toLowerCase();
      if (
        parsed.protocol !== 'https:' ||
        !/^[a-z0-9-]+\.x\.yupoo\.com$/.test(host) ||
        !/^\/albums\/\d+/.test(parsed.pathname)
      ) {
        return res.json({ photos: [] });
      }

      const cacheKey = `${host}${parsed.pathname}`;
      const cached = qcPhotosCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return res.json({ photos: cached.photos });
      }

      const upstream = await fetch(`https://${host}${parsed.pathname}?uid=1`, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://x.yupoo.com/',
        },
        signal: AbortSignal.timeout(7000),
      });

      if (!upstream.ok) {
        return res.json({ photos: [] });
      }

      const html = await upstream.text();
      const rawMatches = [
        ...html.matchAll(
          /(?:data-origin-src|data-src)="((?:https?:)?\/\/photo\.yupoo\.com\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp))"/gi
        ),
      ];

      const uniqueUrls: string[] = [];
      const seenKeys = new Set<string>();
      for (const m of rawMatches) {
        let img = m[1];
        if (img.startsWith('//')) img = `https:${img}`;
        if (!img.startsWith('https://photo.yupoo.com/')) continue;
        // Skip tiny square avatars
        if (img.includes('/square.') || img.includes('/small.')) continue;
        // Deduplicate big.jpg vs medium.jpg of the exact same Yupoo photo ID
        const photoKey = img.replace(/\/[^/]+$/, '').toLowerCase();
        if (seenKeys.has(photoKey)) continue;
        seenKeys.add(photoKey);
        // Normalize to medium.jpg for fast, crisp gallery loading
        const normalizedImg = img.replace(/\/big\.(jpg|jpeg|png|webp)$/i, '/medium.$1');
        uniqueUrls.push(`/api/img-proxy?url=${encodeURIComponent(normalizedImg)}`);
        if (uniqueUrls.length >= 12) break;
      }

      qcPhotosCache.set(cacheKey, {
        photos: uniqueUrls,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });

      return res.json({ photos: uniqueUrls });
    } catch {
      return res.json({ photos: [] });
    }
  });

  // 1. Side AI Catalog Chatbot — checks whether products exist in the 5,175+ spreadsheet or not
  app.post('/api/chat/catalog', async (req, res) => {
    try {
      const ai = await getAiClient();
      const message = String(req.body?.message ?? '').trim();
      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];

      if (!message) {
        return res.status(400).json({ error: 'Please type a question or product name to check.' });
      }

      const allProducts = getAllPublicProducts();
      const searchResult = searchCatalogProducts(allProducts, message, { limit: 6 });

      const categorySummary = CATEGORY_TABS.map((tab) => {
        const count = allProducts.filter((p) => p.category === tab.id).length;
        return `${tab.label}: ${count}`;
      }).join(', ');

      const topBrandsList = getTopBrands(allProducts, 18)
        .map((b) => `${b.brand} (${b.count})`)
        .join(', ');

      const compactMatches = searchResult.matches.map((p) => ({
        name: p.name,
        brand: p.brand,
        category: getCategoryMeta(p.category).label,
        priceUsd: p.price,
        rating: p.rating,
        platform: formatPlatformLabel(p.platform),
        seller: p.sourceSite || 'Verified Sheet',
        hasYupooQc: Boolean(p.yupooUrl),
      }));

      const historyText = history
        .map((h: { role?: string; text?: string }) =>
          `${h.role === 'assistant' ? 'Assistant' : 'User'}: ${String(h.text ?? '').slice(0, 260)}`
        )
        .join('\n');

      const systemInstruction = `You are the USFANS Catalog Assistant sitting right beside a public luxury & streetwear spreadsheet with ${allProducts.length.toLocaleString()} verified items (every item has direct USFANS, Weidian/Taobao/1688, and FindQC links).

YOUR PRIMARY JOB:
- Always answer clearly in natural, concise English (2-4 sentences max).
- Tell the user immediately whether the product or brand they asked about IS in the spreadsheet or NOT in the spreadsheet based strictly on the LIVE CATALOG SEARCH RESULTS provided below.
- Never invent or hallucinate products that are not in the search results.
- If matches ARE found: state how many matches exist, mention 1-3 standout matches with their prices, and remind them they can open the USFANS or FindQC links on the cards below.
- If NO matches are found: clearly say it is not currently in the spreadsheet (and if they asked for Zara or non-trendy formal dress shoes, politely mention that this curated catalog excludes Zara/fast-fashion and non-trendy dress shoes). Otherwise, invite them to submit a link in the "Suggest Item" tab so the AI Reviewer can verify and add it!
- Verified Yupoo QC sellers included: ${VERIFIED_YUPOO_SELLERS.map((s) => `${s.name}${s.password ? ` (pw: ${s.password})` : ''}`).join(', ')}.`;

      const promptInput = `${historyText ? `Recent conversation:\n${historyText}\n\n` : ''}Catalog Overview:
- Total items: ${allProducts.length.toLocaleString()}
- Tabs: ${categorySummary}
- Top brands: ${topBrandsList}

Live Search Results for "${message}":
- Total exact/relevant matches found: ${searchResult.totalMatches}${searchResult.extractedMaxPrice ? ` (filtered under $${searchResult.extractedMaxPrice})` : ''}
- Top matching items: ${JSON.stringify(compactMatches)}

User message: "${message}"`;

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: promptInput,
        store: false,
      });

      const reply = (interaction.output_text || '').trim();
      if (!reply) {
        return res.status(502).json({ error: 'The assistant returned an empty response. Please try again.' });
      }

      res.json({
        reply,
        matchedProducts: searchResult.matches,
        totalMatches: searchResult.totalMatches,
        notFoundQuery: searchResult.totalMatches === 0 ? message : undefined,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. AI Clothing Suggestion Reviewer — validates the link, checks appropriateness & brand standards, and adds approved items publicly
  app.post('/api/suggestions/review', async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const link = String(req.body?.link ?? '').trim();
      const rawCategory = String(req.body?.category ?? 'auto').trim();
      const rawPrice = req.body?.price !== undefined && req.body?.price !== '' ? Number(req.body.price) : undefined;
      const notes = String(req.body?.notes ?? '').trim();
      const rawImageUrl = String(req.body?.imageUrl ?? '').trim();

      // Step 1: Deterministic pre-check on link format, banned fast-fashion, non-trendy shoes, and inappropriate content
      const pre = preValidateSuggestionInput({ name, link, notes });
      if (!pre.ok) {
        const rejected: SuggestionReviewResult = {
          approved: false,
          reason: pre.reason || 'Suggestion did not pass link or catalog quality checks.',
          checks: {
            linkValid: pre.linkValid,
            appropriateItem: pre.appropriateItem,
            brandStandardMet: pre.brandStandardMet,
            notDuplicate: true,
          },
        };
        return res.json(rejected);
      }

      // Step 2: Resolve direct marketplace link (handles Weidian/Taobao/1688/USFANS, k.youshop10.com, and Yupoo albums)
      const resolved = await resolveSubmittedShoppingLink(link);
      if (!resolved.parsed) {
        const rejected: SuggestionReviewResult = {
          approved: false,
          reason: pre.isYupooAlbum
            ? 'We inspected that Yupoo album, but could not find a direct Weidian, Taobao, or 1688 purchase link inside it. Please paste the direct Weidian, Taobao, 1688, or USFANS product link instead.'
            : 'Could not extract a valid Weidian, Taobao, 1688, or USFANS product ID from that link. Please double-check the URL and paste a direct product page link.',
          checks: {
            linkValid: false,
            appropriateItem: true,
            brandStandardMet: true,
            notDuplicate: true,
          },
        };
        return res.json(rejected);
      }

      // Step 3: Duplicate check across the entire 5,175+ catalog + community suggestions
      const allProducts = getAllPublicProducts();
      const duplicateItem = allProducts.find(
        (p) =>
          (p.itemId && p.itemId === resolved.parsed!.itemId) ||
          p.usfansUrl.toLowerCase() === resolved.parsed!.usfansUrl.toLowerCase() ||
          (p.referenceUrl && p.referenceUrl.toLowerCase() === resolved.parsed!.rawUrl.toLowerCase())
      );

      if (duplicateItem) {
        const dupRes: SuggestionReviewResult = {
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
        return res.json(dupRes);
      }

      // Step 4: Gemini AI Review for appropriateness, link coherence, luxury/streetwear standard, brand decoding, and categorization
      const ai = await getAiClient();
      const validCats = CATEGORY_TABS.map((t) => `${t.id} (${t.label})`).join(', ');

      const reviewSystemInstruction = `You are the strict AI Moderator & Curator for a public USFANS luxury & streetwear clothing spreadsheet.
Your job is to review community clothing suggestions before they are published publicly to everyone.

REVIEW CRITERIA (ALL MUST PASS to set approved = true):
1. linkValid: Confirm the submitted URL and parsed marketplace platform/ID look like a genuine direct product link (not spam, unrelated website, or gibberish).
2. appropriateItem: Must be genuine clothing, trendy footwear, fashion accessories, or home/room furniture/decor. REJECT spam, gibberish ("asdfg", "test 123"), offensive/NSFW/illegal items, electronics (phones, cables), toys, or non-fashion junk.
3. brandStandardMet:
   - MUST fit curated luxury, designer, streetwear, sportswear, or hype home-decor standards (e.g., Ralph Lauren, Stüssy, Nike, Jordan, Maison Margiela, Chrome Hearts, Moncler, The North Face, Arc'teryx, Stone Island, Balenciaga, ASICS, New Balance, Adidas Samba/Campus, Rick Owens, Dior, Louis Vuitton, Prada, Supreme, KAWS, Off-White, Corteiz, Denim Tears, Acne Studios, Carhartt WIP, etc.).
   - REJECT Zara and fast-fashion brands (Shein, H&M, Primark, Temu, Bershka).
   - For footwear: ONLY accept genuinely trendy/hype sneakers or boots (Jordan, Nike, Margiela GAT, New Balance, ASICS, Adidas Samba/Campus, Balenciaga 3XL/Track, Rick Owens, Dior B30/B22, LV Skate/Trainer, Salomon, Timberland, UGG). REJECT formal dress shoes, loafers, heels, or random non-trendy luxury shoes.
4. Clean & Decode: If the seller title is disguised (e.g. "pufer america style"), normalize cleanProductName to the real brand + model name (e.g. "Moncler Puffer Jacket") and set identifiedBrand accurately.
5. Keep reviewReason clear, friendly, and 1-2 sentences in English explaining why it was approved or rejected.

Return ONLY a JSON object inside \`\`\`json ... \`\`\` with these exact keys:
{
  "approved": true,
  "linkValid": true,
  "appropriateItem": true,
  "brandStandardMet": true,
  "identifiedBrand": "Brand name",
  "cleanProductName": "Clean canonical product name",
  "category": "tops-hoodies | bottoms-denim | outerwear | footwear | accessories | furniture",
  "estimatedPriceUsd": 55,
  "reviewReason": "Short 1-2 sentence explanation"
}`;

      const reviewPrompt = `Review this community spreadsheet suggestion:
- Submitted Name: "${name}"
- Submitted Link: "${link}"
- Parsed Platform: "${resolved.parsed.platform}" (Item ID: ${resolved.parsed.itemId})
- Canonical USFANS Link: "${resolved.parsed.usfansUrl}"
${resolved.yupooUrl ? `- Source Yupoo Album: "${resolved.yupooUrl}"${resolved.pageTitle ? ` (Album title: "${resolved.pageTitle}")` : ''}` : ''}
- User Selected Category: "${rawCategory}"
- User Estimated Price USD: ${rawPrice && Number.isFinite(rawPrice) ? `$${rawPrice}` : 'not provided'}
- User Notes: "${notes || '(none)'}"

Valid categories: ${validCats}.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: reviewSystemInstruction,
        input: reviewPrompt,
        store: false,
      });

      const rawOutput = (interaction.output_text || '').trim();
      const review = extractJsonFromModelOutput<{
        approved?: boolean;
        linkValid?: boolean;
        appropriateItem?: boolean;
        brandStandardMet?: boolean;
        identifiedBrand?: string;
        cleanProductName?: string;
        category?: string;
        estimatedPriceUsd?: number;
        reviewReason?: string;
      }>(rawOutput);

      if (!review) {
        return res.status(502).json({
          error: 'AI reviewer returned an unreadable verdict. Please try submitting again.',
        });
      }

      const passedAll = Boolean(
        review.approved && review.linkValid && review.appropriateItem && review.brandStandardMet
      );

      if (!passedAll) {
        const rejected: SuggestionReviewResult = {
          approved: false,
          reason:
            review.reviewReason ||
            'The AI reviewer determined this item or link does not meet catalog guidelines.',
          checks: {
            linkValid: Boolean(review.linkValid),
            appropriateItem: Boolean(review.appropriateItem),
            brandStandardMet: Boolean(review.brandStandardMet),
            notDuplicate: true,
          },
        };
        return res.json(rejected);
      }

      const finalCategory: CategoryTabId =
        rawCategory !== 'auto' && CATEGORY_TABS.some((t) => t.id === rawCategory)
          ? (rawCategory as CategoryTabId)
          : normalizeCategoryFromLabel(review.category || review.cleanProductName || name);

      const finalPrice =
        rawPrice && Number.isFinite(rawPrice) && rawPrice > 0
          ? Number(rawPrice.toFixed(2))
          : Number(Math.max(8, Math.min(450, Number(review.estimatedPriceUsd) || 45)).toFixed(2));

      const finalImageUrl =
        rawImageUrl && (rawImageUrl.startsWith('/api/img-proxy?') || isSafeExternalImageUrl(rawImageUrl))
          ? rawImageUrl
          : resolved.imageUrl || '';

      const cleanedTitle = cleanProductTitleAndBrand(
        String(review.cleanProductName || name).trim(),
        String(review.identifiedBrand || name.split(/\s+/)[0] || 'Designer').trim()
      );

      const newProduct: ProductItem = {
        id: `community-${resolved.parsed.itemId}-${Date.now().toString(36)}`,
        name: cleanedTitle.name,
        brand: cleanedTitle.brand,
        category: finalCategory,
        platform: resolved.parsed.platform,
        itemId: resolved.parsed.itemId,
        usfansUrl: resolved.parsed.usfansUrl,
        referenceUrl: resolved.parsed.rawUrl,
        qcUrl: resolved.parsed.qcUrl || buildQcUrl(resolved.parsed.platform, resolved.parsed.itemId),
        yupooUrl: resolved.yupooUrl,
        imageUrl: finalImageUrl,
        sourceSite: 'Community Suggested (AI Verified)',
        price: finalPrice,
        rating: 4.8,
        reviewsCount: 1,
        monthlySales: 120,
        trendStatus: 'steady',
        trendDeltaPct: 0,
        notes:
          notes ||
          `AI-verified community suggestion · ${formatPlatformLabel(resolved.parsed.platform)} #${resolved.parsed.itemId}`,
        liveUpdatedAt: new Date().toISOString(),
      };

      saveCommunitySuggestion(newProduct);

      const approvedResult: SuggestionReviewResult = {
        approved: true,
        reason:
          review.reviewReason ||
          `Verified direct ${formatPlatformLabel(newProduct.platform)} link and added "${newProduct.name}" to ${getCategoryMeta(finalCategory).label}.`,
        checks: {
          linkValid: true,
          appropriateItem: true,
          brandStandardMet: true,
          notDuplicate: true,
        },
        product: newProduct,
      };

      res.json(approvedResult);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Multimodal AI Brand & Product Image Decoder (used when inspecting/decoding disguised row titles)
  app.post('/api/catalog/identify-brand', async (req, res) => {
    try {
      const ai = await getAiClient();
      const {
        rawTitle = '',
        imageUrl = '',
        imageBase64 = '',
        imageMimeType = 'image/jpeg',
        productUrl = '',
      } = req.body ?? {};

      if (!rawTitle && !imageUrl && !imageBase64) {
        return res.status(400).json({
          error: 'Provide a listing title, product image URL, or uploaded product photo to identify the brand.',
        });
      }

      const parsedLink = productUrl ? parseMarketplaceLink(String(productUrl)) : null;

      let resolvedBase64 =
        typeof imageBase64 === 'string' ? imageBase64.replace(/^data:[^;]+;base64,/, '') : '';
      let resolvedMime =
        typeof imageMimeType === 'string' && imageMimeType.startsWith('image/')
          ? imageMimeType
          : 'image/jpeg';

      if (!resolvedBase64 && imageUrl && isSafeExternalImageUrl(String(imageUrl))) {
        try {
          const imgRes = await fetch(String(imageUrl), {
            headers: { 'User-Agent': 'Mozilla/5.0', Referer: '' },
            signal: AbortSignal.timeout(8000),
          });
          if (imgRes.ok) {
            const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
            if (contentType.startsWith('image/')) {
              const arrayBuf = await imgRes.arrayBuffer();
              if (arrayBuf.byteLength > 0 && arrayBuf.byteLength <= 4 * 1024 * 1024) {
                resolvedBase64 = Buffer.from(arrayBuf).toString('base64');
                resolvedMime = contentType.split(';')[0];
              }
            }
          }
        } catch (imgErr) {
          console.warn('Could not fetch remote product image for visual decode:', imgErr);
        }
      }

      const instruction = `You are a luxury fashion, streetwear, sneaker, and home-design product identifier for USFANS spreadsheets (Weidian, Taobao, and 1688 listings).
Sellers frequently disguise brand names using vague titles like "pufer america style", "outdoor mountain 1996 coat", or "classic horse polo knit".
Examine the product photo (if provided) AND the raw listing title to identify the REAL brand and clean canonical product name.

Return ONLY a JSON object inside \`\`\`json ... \`\`\` with:
{
  "identifiedBrand": "Exact real brand name",
  "cleanProductName": "Clean brand + model product name",
  "category": "one of: tops-hoodies | bottoms-denim | outerwear | footwear | accessories | furniture",
  "confidence": "high | medium | low",
  "visualClues": "Short 1-sentence explanation",
  "estimatedPriceUsd": 65
}`;

      const inputParts: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];

      if (resolvedBase64) {
        inputParts.push({
          type: 'image',
          mime_type: resolvedMime,
          data: resolvedBase64,
        });
      }

      inputParts.push({
        type: 'text',
        text: `Raw listing title: "${rawTitle || '(none)'}"\nProduct URL: "${productUrl || '(none)'}"\nIdentify the real brand and clean spreadsheet product name now.`,
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: instruction,
        input: inputParts,
        store: false,
      });

      const rawOutput = interaction.output_text || '';
      const parsed = extractJsonFromModelOutput<{
        identifiedBrand?: string;
        cleanProductName?: string;
        category?: string;
        confidence?: 'high' | 'medium' | 'low';
        visualClues?: string;
        estimatedPriceUsd?: number;
      }>(rawOutput);

      if (!parsed || !parsed.cleanProductName) {
        return res.status(502).json({
          error: 'Could not parse brand identification from Gemini response.',
        });
      }

      res.json({
        identifiedBrand: String(parsed.identifiedBrand || 'Designer').trim(),
        cleanProductName: String(parsed.cleanProductName).trim(),
        originalTitle: String(rawTitle || '').trim(),
        category: normalizeCategoryFromLabel(String(parsed.category || parsed.cleanProductName)),
        confidence:
          parsed.confidence === 'high' || parsed.confidence === 'low' ? parsed.confidence : 'medium',
        visualClues: String(parsed.visualClues || 'Matched brand signature and silhouette.').trim(),
        estimatedPriceUsd: Number(parsed.estimatedPriceUsd) || 55,
        usfansUrl: parsedLink?.usfansUrl || '',
        referenceUrl: parsedLink?.rawUrl || '',
        platform: parsedLink?.platform || 'weidian',
        imageUrl: imageUrl || '',
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const distPath = path.resolve(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(distPath, 'index.html')));

  if (!isProd) {
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const viteReady = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          hmr: hmrEnabled,
          watch: hmrEnabled ? { ignored: ['**/docs/**', '**/dist/**'] } : null,
        },
        appType: 'spa',
      })
    );
    app.use((req, res, next) => {
      viteReady
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) {
        return res.sendFile(path.join(distPath, 'index.html'));
      }
      next();
    });
  }

  const cliPortIdx = process.argv.findIndex((a) => a === '--port' || a === '-p');
  const cliPortArg =
    cliPortIdx !== -1 && process.argv[cliPortIdx + 1]
      ? process.argv[cliPortIdx + 1]
      : process.argv.find((a) => a.startsWith('--port='))?.split('=')[1];
  const port = Number(cliPortArg) || Number(process.env.PORT) || 3000;

  const cliHostIdx = process.argv.findIndex((a) => a === '--host');
  const cliHostArg =
    cliHostIdx !== -1 && process.argv[cliHostIdx + 1]
      ? process.argv[cliHostIdx + 1]
      : process.argv.find((a) => a.startsWith('--host='))?.split('=')[1];
  const host = cliHostArg || '0.0.0.0';

  app.listen(port, host, () => {
    console.log(`USFANS Sheet Studio server listening on http://${host}:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
