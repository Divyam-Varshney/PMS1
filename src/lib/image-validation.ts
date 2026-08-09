// ============================================================================
// File: src/lib/image-validation.ts
// Purpose: Server-side validation of remote image URLs returned by AI image
//          search. Filters out expired, 404, or non-image responses BEFORE the
//          results are sent to the frontend, so the admin only ever sees
//          images that are actually loadable.
//
//  Phase 44.7.3 — Provider-Independent Image Search
//
//  Why this exists:
//  ─────────────────
//  The Z.AI SDK's image search returns real URLs from z-cdn.chatglm.cn, but:
//    • Some URLs may have expired (z-cdn objects have ~7 day TTL).
//    • Some URLs may have been removed by the source.
//    • Some URLs may return non-image content types (HTML 404 pages, etc.).
//
//  This module validates each URL by sending a HEAD request (lighter than GET)
//  and confirming the response is HTTP 200 with an image/* content-type. If
//  HEAD is not supported (rare), it falls back to a GET with Range: bytes=0-0.
//
//  Performance characteristics:
//    • Per-request timeout: 5 seconds (AbortSignal.timeout)
//    • Overall deadline:    15 seconds (returns whatever is ready)
//    • Concurrency:         6 (semaphore pattern — avoid overwhelming network)
//    • Cache TTL:           5 minutes (in-memory Map — same URL → same result)
// ============================================================================

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ValidationResult {
  url: string;
  valid: boolean;
  contentType?: string;
  statusCode?: number;
  contentLength?: number;
  /** Parsed width in pixels (from image-search-mcp metadata if available). */
  width?: number;
  /** Parsed height in pixels (from image-search-mcp metadata if available). */
  height?: number;
  /** Time spent validating in ms (for diagnostics). */
  durationMs?: number;
  /** Error message if validation failed. */
  error?: string;
}

export interface ScoredResult extends ValidationResult {
  score: number;
  /** Original source label from the search provider. */
  source: string;
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const PER_REQUEST_TIMEOUT_MS = 5_000;
const OVERALL_DEADLINE_MS = 15_000;
const CONCURRENCY_LIMIT = 6;
const VALIDATION_CACHE_TTL_MS = 5 * 60 * 1_000; // 5 minutes

const ALLOWED_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/avif",
  "image/svg+xml",
]);

// Domains that are considered trusted pharmacy / e-commerce sources.
const PHARMACY_DOMAINS = [
  "1mg.com",
  "apollopharmacy.in",
  "apollo247.com",
  "pharmeasy.in",
  "netmeds.com",
  "amazon.in",
  "amazon.com",
  "practo.com",
  "medplusmart.com",
  "medplus.in",
  "pharmaceuticaljournal",
  "davaaikart",
  "healthpotli",
  "zepto",
  "instamart",
  "zepto.com",
];

// z-cdn is the Z.AI CDN — it hosts the search results, so it's always valid.
const ZAI_CDN_DOMAIN = "z-cdn.chatglm.cn";

// URL path terms that suggest a real product packaging photo (not a banner,
// logo, or stock-photo collage). Higher score = more relevant.
const PACKAGING_TERMS = [
  "product", "pack", "box", "bottle", "strip", "tablet", "capsule",
  "medicine", "drug", "pharma", "image-search-mcp", "front", "label",
];

// ---------------------------------------------------------------------------
// Validation cache (in-memory, 5-minute TTL)
//
// Keyed by URL. Caches both successful and failed validations to avoid
// re-fetching the same expired URL on every search refresh.
// ---------------------------------------------------------------------------

interface CacheEntry {
  result: ValidationResult;
  ts: number;
}

const _validationCache = new Map<string, CacheEntry>();

/** Visible for diagnostics — returns the current cache size. */
export function getValidationCacheSize(): number {
  return _validationCache.size;
}

/** Clear the validation cache (used when forcing a fresh search). */
export function clearValidationCache(): void {
  _validationCache.clear();
}

function getCached(url: string): ValidationResult | null {
  const entry = _validationCache.get(url);
  if (!entry) return null;
  if (Date.now() - entry.ts > VALIDATION_CACHE_TTL_MS) {
    _validationCache.delete(url);
    return null;
  }
  return entry.result;
}

function setCached(url: string, result: ValidationResult): void {
  // Cap cache size to prevent unbounded growth (LRU-ish — evict oldest).
  if (_validationCache.size > 500) {
    const oldest = [..._validationCache.entries()].sort(
      (a, b) => a[1].ts - b[1].ts
    )[0];
    if (oldest) _validationCache.delete(oldest[0]);
  }
  _validationCache.set(url, { result, ts: Date.now() });
}

// ---------------------------------------------------------------------------
// Single-URL validation
// ---------------------------------------------------------------------------

/**
 * Validate a single image URL by sending a HEAD request first, then falling
 * back to a GET with Range: bytes=0-0 if HEAD fails or doesn't return an
 * image content-type.
 *
 * Returns a ValidationResult — never throws.
 */
async function validateSingleUrl(url: string): Promise<ValidationResult> {
  // Defensive — only validate http(s) URLs.
  if (!url || (!url.startsWith("http://") && !url.startsWith("https://"))) {
    return { url, valid: false, error: "Invalid URL scheme" };
  }

  const startedAt = Date.now();
  const baseResult: ValidationResult = { url, valid: false };

  // ── Attempt 1: HEAD request ──
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(PER_REQUEST_TIMEOUT_MS),
      headers: {
        // Some CDNs require a user agent, else they 403.
        "User-Agent":
          "Mozilla/5.0 (compatible; PMS-ImageValidator/1.0; +https://pradeepmedical.com)",
      },
    });

    baseResult.statusCode = res.status;
    baseResult.contentType = res.headers.get("content-type") || undefined;
    const clHeader = res.headers.get("content-length");
    baseResult.contentLength = clHeader ? parseInt(clHeader, 10) : undefined;

    if (res.ok && baseResult.contentType) {
      const ct = baseResult.contentType.split(";")[0].trim().toLowerCase();
      if (ALLOWED_CONTENT_TYPES.has(ct)) {
        baseResult.valid = true;
        baseResult.durationMs = Date.now() - startedAt;
        return baseResult;
      }
    }
    // If HEAD returned 405 Method Not Allowed, fall through to GET.
    // If HEAD returned 404, the URL is definitively invalid — return early.
    if (res.status === 404 || res.status === 410) {
      baseResult.valid = false;
      baseResult.error = `HTTP ${res.status}`;
      baseResult.durationMs = Date.now() - startedAt;
      return baseResult;
    }
  } catch (e: any) {
    // HEAD failed (network error, timeout, etc.) — fall through to GET.
    baseResult.error = `HEAD: ${e?.name || "error"}`;
  }

  // ── Attempt 2: GET with Range: bytes=0-0 ──
  // Used when HEAD is not supported (405) or returned a non-image content-type
  // (some CDNs return text/html on HEAD but the actual bytes are an image).
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(PER_REQUEST_TIMEOUT_MS),
      headers: {
        Range: "bytes=0-0",
        "User-Agent":
          "Mozilla/5.0 (compatible; PMS-ImageValidator/1.0; +https://pradeepmedical.com)",
      },
    });

    baseResult.statusCode = res.status;
    baseResult.contentType = res.headers.get("content-type") || undefined;

    // 200 OK or 206 Partial Content (Range honored)
    if ((res.ok || res.status === 206) && baseResult.contentType) {
      const ct = baseResult.contentType.split(";")[0].trim().toLowerCase();
      if (ALLOWED_CONTENT_TYPES.has(ct)) {
        baseResult.valid = true;
        baseResult.error = undefined;
        baseResult.durationMs = Date.now() - startedAt;
        return baseResult;
      }
    }

    baseResult.valid = false;
    baseResult.error = baseResult.error || `HTTP ${res.status}`;
  } catch (e: any) {
    baseResult.valid = false;
    baseResult.error = `GET: ${e?.name || "error"}`;
  }

  baseResult.durationMs = Date.now() - startedAt;
  return baseResult;
}

// ---------------------------------------------------------------------------
// Concurrent validation with overall deadline
//
// Implements a simple semaphore pattern:
//   • Start up to CONCURRENCY_LIMIT workers.
//   • Each worker pulls the next URL off the queue.
//   • An overall deadline (15s) caps total runtime — when reached, workers
//     stop and any un-validated URLs are marked as invalid.
// ---------------------------------------------------------------------------

export async function validateImageUrls(
  urls: string[]
): Promise<ValidationResult[]> {
  if (urls.length === 0) return [];

  // De-duplicate while preserving order.
  const seen = new Set<string>();
  const uniqueUrls: string[] = [];
  for (const u of urls) {
    if (!seen.has(u)) {
      seen.add(u);
      uniqueUrls.push(u);
    }
  }

  // Pre-populate results from cache where available — this skips re-validation
  // of URLs we already validated within the last 5 minutes.
  const results: ValidationResult[] = new Array(uniqueUrls.length);
  const pending: number[] = [];
  for (let i = 0; i < uniqueUrls.length; i++) {
    const cached = getCached(uniqueUrls[i]);
    if (cached) {
      results[i] = cached;
    } else {
      pending.push(i);
    }
  }

  // If everything was cached, return immediately.
  if (pending.length === 0) {
    return results;
  }

  const startTime = Date.now();
  const deadline = startTime + OVERALL_DEADLINE_MS;
  let nextPending = 0;

  // Worker — pulls URLs off pending[] and validates them.
  const worker = async (): Promise<void> => {
    while (Date.now() < deadline) {
      const myIdx = nextPending++;
      if (myIdx >= pending.length) return;
      const urlIdx = pending[myIdx];
      const url = uniqueUrls[urlIdx];

      try {
        const result = await validateSingleUrl(url);
        results[urlIdx] = result;
        setCached(url, result);
      } catch {
        // Defensive — validateSingleUrl shouldn't throw, but if it does:
        const fallback: ValidationResult = {
          url,
          valid: false,
          error: "Unexpected validation error",
        };
        results[urlIdx] = fallback;
        setCached(url, fallback);
      }
    }
    // Deadline reached — worker exits.
  };

  // Start workers (up to CONCURRENCY_LIMIT).
  const workerCount = Math.min(CONCURRENCY_LIMIT, pending.length);
  const workers = Array.from({ length: workerCount }, () => worker());

  // Race against overall deadline — when deadline fires, stop waiting.
  // The timeout also acts as a circuit-breaker: workers will exit on next loop.
  const deadlinePromise = new Promise<void>((resolve) => {
    setTimeout(() => resolve(), OVERALL_DEADLINE_MS + 100);
  });

  await Promise.race([Promise.all(workers), deadlinePromise]);

  // Fill any slots that weren't validated (deadline hit) with invalid markers.
  for (let i = 0; i < results.length; i++) {
    if (!results[i]) {
      results[i] = {
        url: uniqueUrls[i],
        valid: false,
        error: "Validation timed out",
      };
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// Relevance scoring
//
// Scores each validated image based on how likely it is to be a real product
// packaging photo (vs. a logo, banner, or stock photo).
//
// Higher score = more relevant. Used to sort results before returning to the
// frontend so the admin sees the best images first.
// ---------------------------------------------------------------------------

/**
 * Parse a dimension string like "1500px" or "1500" into a number.
 * Returns undefined if the input is missing or unparseable.
 */
function parseDimension(value: string | number | undefined): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }
  const s = String(value).trim().toLowerCase().replace("px", "").trim();
  const n = parseInt(s, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * Score a validated image based on URL heuristics and dimensions.
 *
 * Scoring breakdown (max ~100):
 *   • Pharmacy domain in URL:        +30
 *   • Z.AI CDN in URL (always safe): +20
 *   • Packaging-related terms:       +15
 *   • Product name token match:      +15
 *   • Square aspect ratio (0.9-1.1): +20  (near-square: 0.75-1.33: +10)
 *   • Reasonable dimensions:         +15  (200-2000 px each side)
 *
 * Negative signals:
 *   • URL contains "banner", "logo", "icon", "avatar": -25
 */
export function scoreImageResult(
  result: ValidationResult,
  source: string,
  productName: string,
  brandName?: string
): number {
  let score = 0;
  const urlLower = result.url.toLowerCase();
  const sourceLower = (source || "").toLowerCase();

  // Pharmacy domain bonus (in URL or source name).
  for (const domain of PHARMACY_DOMAINS) {
    if (urlLower.includes(domain) || sourceLower.includes(domain)) {
      score += 30;
      break;
    }
  }

  // Z.AI CDN bonus — these URLs are always accessible (CDN-backed).
  if (urlLower.includes(ZAI_CDN_DOMAIN)) {
    score += 20;
  }

  // Packaging-related terms in URL.
  for (const term of PACKAGING_TERMS) {
    if (urlLower.includes(term)) {
      score += 15;
      break;
    }
  }

  // Product name token match (first word, e.g. "crocin" from "Crocin 650").
  if (productName) {
    const firstToken = productName.trim().toLowerCase().split(/\s+/)[0];
    if (firstToken && firstToken.length >= 3 && urlLower.includes(firstToken)) {
      score += 15;
    }
  }

  // Brand name match.
  if (brandName) {
    const brandLower = brandName.trim().toLowerCase();
    if (brandLower.length >= 2 && (urlLower.includes(brandLower) || sourceLower.includes(brandLower))) {
      score += 10;
    }
  }

  // Dimensions — prefer square (better for product cards) and reasonable size.
  const width = parseDimension(result.width as any);
  const height = parseDimension(result.height as any);

  if (width && height) {
    const ratio = width / height;
    if (ratio >= 0.9 && ratio <= 1.1) {
      score += 20; // Square — ideal for product cards.
    } else if (ratio >= 0.75 && ratio <= 1.33) {
      score += 10; // Near-square — still good.
    } else if (ratio < 0.5 || ratio > 2) {
      score -= 10; // Wide banner / tall strip — probably not a product photo.
    }

    // Reasonable dimensions — not too small (icon) or too large (banner).
    if (width >= 200 && width <= 2000 && height >= 200 && height <= 2000) {
      score += 15;
    } else if (width < 100 || height < 100) {
      score -= 15; // Tiny — probably a thumbnail/icon.
    }
  } else {
    // No dimensions known — small penalty (we can't assess suitability).
    score -= 5;
  }

  // Negative signals — probably not a product photo.
  const negativeTerms = ["banner", "logo", "icon", "avatar", "sprite", "favicon"];
  for (const term of negativeTerms) {
    if (urlLower.includes(term)) {
      score -= 25;
      break;
    }
  }

  return score;
}

/**
 * Validate, score, and sort a list of image URLs.
 *
 * Returns only the valid results, sorted by relevance score (highest first).
 */
export async function validateAndScoreImages(
  images: Array<{
    url: string;
    source: string;
    width?: string | number;
    height?: string | number;
  }>,
  productName: string,
  brandName?: string
): Promise<{
  results: ScoredResult[];
  totalChecked: number;
  validCount: number;
  invalidCount: number;
  durationMs: number;
}> {
  const startedAt = Date.now();
  const urls = images.map((img) => img.url);

  const validations = await validateImageUrls(urls);

  // Merge dimensions from the search provider into the validation results
  // (the HEAD request rarely returns width/height — but the search provider
  // almost always does).
  const merged = validations.map((v, i) => {
    const img = images[i];
    const width = parseDimension(img.width);
    const height = parseDimension(img.height);
    return {
      ...v,
      width: width ?? (v.width as any),
      height: height ?? (v.height as any),
      source: img.source,
    };
  });

  const valid = merged.filter((r) => r.valid);

  // Score the valid results.
  const scored: ScoredResult[] = valid.map((r) => ({
    ...r,
    score: scoreImageResult(r, r.source, productName, brandName),
  }));

  // Sort by score descending.
  scored.sort((a, b) => b.score - a.score);

  return {
    results: scored,
    totalChecked: images.length,
    validCount: valid.length,
    invalidCount: images.length - valid.length,
    durationMs: Date.now() - startedAt,
  };
}
