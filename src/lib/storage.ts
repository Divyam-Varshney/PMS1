// ============================================================================
// File: src/lib/storage.ts
// Purpose: Cloud storage abstraction for file uploads (images, prescriptions,
//          payment screenshots, QR codes, brand/category logos).
//
// PROVIDER: Supabase Storage (S3-compatible object storage)
//   The project already uses Supabase PostgreSQL, so Supabase Storage is the
//   natural choice — single account, single bill, built-in CDN, public URLs,
//   and first-class Vercel/serverless support.
//
// ARCHITECTURE:
//   Two adapters behind a single StorageAdapter interface:
//     1. SupabaseStorageAdapter  — production (Vercel). Uses the Supabase
//        Storage REST API via @supabase/supabase-js. Files persist in the
//        cloud and are served via Supabase's global CDN.
//     2. LocalStorageAdapter     — dev fallback. Writes to public/uploads/
//        on the local filesystem. Used automatically when Supabase env vars
//        are not set, so the app works out-of-the-box in a local dev sandbox.
//
// BUCKETS (created via SQL in the Supabase project):
//   products       (public)  — product gallery images
//   brands         (public)  — brand logos
//   categories     (public)  — category images
//   qr-codes       (public)  — payment QR code images
//   store          (public)  — store logo / favicon assets
//   prescriptions  (private) — customer-uploaded prescription images
//   payments       (private) — payment screenshot uploads
//
// PUBLIC vs PRIVATE:
//   Public buckets serve files at a stable CDN URL (no signed URL needed) —
//   ideal for product images, logos, etc.
//   Private buckets (prescriptions, payments) require signed URLs for
//   time-limited access. The getSignedUrl() method generates these.
//
// USAGE:
//   import { storage } from "@/lib/storage";
//   const { url } = await storage.upload("brands", file, { ownerId: brandId });
//   await storage.delete("brands", oldUrl);
//   const signed = await storage.getSignedUrl("prescriptions", path, 3600);
// ============================================================================

import { writeFile, mkdir, unlink, readFile } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { randomUUID } from "crypto";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type StorageBucket =
  | "products"
  | "brands"
  | "categories"
  | "qr-codes"
  | "store"
  | "prescriptions"
  | "payments";

export interface UploadResult {
  /** Public URL (public buckets) or relative path (private buckets). */
  url: string;
  /** Storage object key within the bucket. */
  key: string;
  /** File size in bytes. */
  size: number;
  /** Detected/normalized MIME type. */
  contentType: string;
  /** Original filename (sanitized). */
  originalName: string;
}

export interface UploadOptions {
  /** ID prefix for the filename (e.g. brandId, productId). Keeps files
   *  organized and makes orphan detection easier. */
  ownerId?: string;
  /** Override the generated filename (rarely needed). */
  filename?: string;
}

interface StorageAdapter {
  upload(
    bucket: StorageBucket,
    file: File | Buffer,
    opts?: UploadOptions
  ): Promise<UploadResult>;
  delete(bucket: StorageBucket, urlOrKey: string): Promise<void>;
  getPublicUrl(bucket: StorageBucket, key: string): string;
  getSignedUrl(bucket: StorageBucket, key: string, expiresIn?: number): Promise<string>;
}

// ---------------------------------------------------------------------------
// Constants — allowed MIME types & size limits
// ---------------------------------------------------------------------------

const ALLOWED_IMAGE_MIME = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** Buckets that serve files publicly via CDN. */
const PUBLIC_BUCKETS: Set<StorageBucket> = new Set([
  "products",
  "brands",
  "categories",
  "qr-codes",
  "store",
]);

// ---------------------------------------------------------------------------
// Validation helpers (shared by both adapters)
// ---------------------------------------------------------------------------

function validateImage(file: { type?: string; size: number; name?: string }) {
  const mime = (file.type || "").split(";")[0].trim();
  if (!ALLOWED_IMAGE_MIME.includes(mime)) {
    throw new StorageError(
      `Unsupported file type: ${mime || "unknown"}. Allowed: JPG, PNG, WEBP, GIF.`,
      400
    );
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new StorageError(
      `File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum 10 MB.`,
      400
    );
  }
  return mime;
}

function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 50) || "file"
  );
}

function generateKey(
  bucket: StorageBucket,
  file: { name?: string; type?: string },
  opts?: UploadOptions
): string {
  const mime = (file.type || "image/png").split(";")[0].trim();
  const ext = MIME_TO_EXT[mime] || "png";
  const owner = opts?.ownerId ? `${opts.ownerId}-` : "";
  const safeName = file.name ? sanitizeFilename(file.name) : "upload";
  const unique = randomUUID().slice(0, 8);
  return opts?.filename || `${owner}${safeName}-${unique}.${ext}`;
}

/** Custom error with HTTP status code for clean API error handling. */
export class StorageError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = "StorageError";
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// LocalStorageAdapter — dev/sandbox fallback (writes to public/uploads/)
// ---------------------------------------------------------------------------

class LocalStorageAdapter implements StorageAdapter {
  private baseDir = path.join(process.cwd(), "public", "uploads");

  /** Map a storage bucket to its local filesystem folder name. */
  private bucketFolder(bucket: StorageBucket): string {
    const dirMap: Record<StorageBucket, string> = {
      products: "products",
      brands: "brands",
      categories: "categories",
      "qr-codes": "qr",
      store: "store",
      prescriptions: "prescriptions",
      payments: "payments",
    };
    return dirMap[bucket];
  }

  private bucketDir(bucket: StorageBucket): string {
    return path.join(this.baseDir, this.bucketFolder(bucket));
  }

  async upload(
    bucket: StorageBucket,
    file: File | Buffer,
    opts?: UploadOptions
  ): Promise<UploadResult> {
    let buffer: Buffer;
    let mime: string;
    let originalName: string;
    let size: number;

    if (file instanceof File) {
      mime = validateImage(file);
      buffer = Buffer.from(await file.arrayBuffer());
      originalName = file.name;
      size = file.size;
    } else {
      // Buffer — assume image; skip strict validation (used for URL imports)
      mime = "image/png";
      buffer = file;
      originalName = opts?.filename || "imported";
      size = buffer.length;
      if (size > MAX_FILE_SIZE) {
        throw new StorageError("File too large. Maximum 10 MB.", 400);
      }
    }

    const dir = this.bucketDir(bucket);
    await mkdir(dir, { recursive: true });

    const key = generateKey(bucket, { name: originalName, type: mime }, opts);
    const fullPath = path.join(dir, key);
    await writeFile(fullPath, buffer);

    // Public buckets: serve directly from /public/uploads (fast, no auth).
    // Private buckets (prescriptions, payments): route through /api/file proxy
    // so access is authenticated + works identically in cloud mode.
    const url = PUBLIC_BUCKETS.has(bucket)
      ? `/uploads/${this.bucketFolder(bucket)}/${key}`
      : `/api/file/${bucket}/${key}`;

    return { url, key, size, contentType: mime, originalName };
  }

  async delete(bucket: StorageBucket, urlOrKey: string): Promise<void> {
    try {
      const filename = extractStorageKey(urlOrKey);
      const fullPath = path.join(this.baseDir, this.bucketFolder(bucket), filename);
      if (existsSync(fullPath)) await unlink(fullPath);
    } catch {
      // Best-effort — ignore errors for missing files.
    }
  }

  getPublicUrl(bucket: StorageBucket, key: string): string {
    return `/uploads/${this.bucketFolder(bucket)}/${key}`;
  }

  async getSignedUrl(
    bucket: StorageBucket,
    key: string,
    _expiresIn = 3600
  ): Promise<string> {
    // Local dev has no auth — just return the direct path.
    return this.getPublicUrl(bucket, key);
  }
}

// ---------------------------------------------------------------------------
// SupabaseStorageAdapter — production (Vercel). Uses @supabase/supabase-js.
// ---------------------------------------------------------------------------

class SupabaseStorageAdapter implements StorageAdapter {
  private client: import("@supabase/supabase-js").SupabaseClient;
  private projectUrl: string;

  constructor(url: string, serviceKey: string) {
    // Lazy import to keep the local adapter zero-dependency in dev.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createClient } = require("@supabase/supabase-js");
    this.client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    this.projectUrl = url;
  }

  async upload(
    bucket: StorageBucket,
    file: File | Buffer,
    opts?: UploadOptions
  ): Promise<UploadResult> {
    let buffer: Buffer;
    let mime: string;
    let originalName: string;
    let size: number;

    if (file instanceof File) {
      mime = validateImage(file);
      buffer = Buffer.from(await file.arrayBuffer());
      originalName = file.name;
      size = file.size;
    } else {
      mime = "image/png";
      buffer = file;
      originalName = opts?.filename || "imported";
      size = buffer.length;
      if (size > MAX_FILE_SIZE) {
        throw new StorageError("File too large. Maximum 10 MB.", 400);
      }
    }

    const key = generateKey(bucket, { name: originalName, type: mime }, opts);

    const { error } = await this.client.storage
      .from(bucket)
      .upload(key, buffer, {
        contentType: mime,
        cacheControl: "3600",
        upsert: false,
      });

    if (error) {
      throw new StorageError(
        `Upload failed: ${error.message}`,
        error.statusCode || 500
      );
    }

    const isPublic = PUBLIC_BUCKETS.has(bucket);
    // Public buckets: return the CDN URL for direct <img src> use.
    // Private buckets: return a proxy path (/api/file/<bucket>/<key>) so
    // access is authenticated via the proxy, which generates a signed URL.
    const url = isPublic
      ? this.getPublicUrl(bucket, key)
      : `/api/file/${bucket}/${key}`;

    return { url, key, size, contentType: mime, originalName };
  }

  async delete(bucket: StorageBucket, urlOrKey: string): Promise<void> {
    try {
      // Extract the key from any URL format (CDN URL, proxy path, legacy
      // local path, or bare key).
      let key = extractStorageKey(urlOrKey);

      const { error } = await this.client.storage.from(bucket).remove([key]);
      if (error) {
        console.error(`[storage] delete failed for ${bucket}/${key}:`, error.message);
      }
    } catch (e) {
      console.error(`[storage] delete error:`, e);
    }
  }

  getPublicUrl(bucket: StorageBucket, key: string): string {
    const { data } = this.client.storage.from(bucket).getPublicUrl(key);
    return data.publicUrl;
  }

  async getSignedUrl(
    bucket: StorageBucket,
    key: string,
    expiresIn = 3600
  ): Promise<string> {
    const { data, error } = await this.client.storage
      .from(bucket)
      .createSignedUrl(key, expiresIn);
    if (error || !data?.signedUrl) {
      throw new StorageError(
        `Failed to generate signed URL: ${error?.message || "unknown"}`,
        500
      );
    }
    return data.signedUrl;
  }
}

// ---------------------------------------------------------------------------
// Singleton — auto-select adapter based on environment variables.
// ---------------------------------------------------------------------------

let _adapter: StorageAdapter | null = null;

function getAdapter(): StorageAdapter {
  if (_adapter) return _adapter;

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (supabaseUrl && supabaseKey) {
    // Production mode — use Supabase Storage.
    _adapter = new SupabaseStorageAdapter(supabaseUrl, supabaseKey);
  } else {
    // Dev mode — fall back to local filesystem.
    _adapter = new LocalStorageAdapter();
  }
  return _adapter;
}

// ---------------------------------------------------------------------------
// Public API — the `storage` singleton used throughout the app.
// ---------------------------------------------------------------------------

export const storage: StorageAdapter = {
  upload: (bucket, file, opts) => getAdapter().upload(bucket, file, opts),
  delete: (bucket, urlOrKey) => getAdapter().delete(bucket, urlOrKey),
  getPublicUrl: (bucket, key) => getAdapter().getPublicUrl(bucket, key),
  getSignedUrl: (bucket, key, expiresIn) =>
    getAdapter().getSignedUrl(bucket, key, expiresIn),
};

// ---------------------------------------------------------------------------
// Helpers for migration — extract bucket + key from any stored URL/path.
// Used by the image-serving proxy and delete-on-replace logic.
// ---------------------------------------------------------------------------

/**
 * Extract the storage object key from any stored URL/path format:
 *   - `/api/file/prescriptions/abc-123.jpg`  → `abc-123.jpg`
 *   - `/uploads/prescriptions/abc-123.jpg`   → `abc-123.jpg`  (legacy local)
 *   - `https://...supabase.co/storage/v1/object/public/products/abc.jpg` → `abc.jpg`
 *   - `abc-123.jpg`                           → `abc-123.jpg`  (bare key)
 */
export function extractStorageKey(urlOrKey: string): string {
  if (!urlOrKey) return urlOrKey;
  // Supabase public CDN URL: .../object/public/<bucket>/<key>
  if (urlOrKey.includes("/object/public/")) {
    return urlOrKey.split("/object/public/")[1].split("/").slice(1).join("/");
  }
  // Supabase signed URL: .../object/sign/<bucket>/<key>?token=...
  if (urlOrKey.includes("/object/sign/")) {
    return urlOrKey.split("/object/sign/")[1].split("/").slice(1).join("/").split("?")[0];
  }
  // Proxy path: /api/file/<bucket>/<key>
  if (urlOrKey.startsWith("/api/file/")) {
    return urlOrKey.split("/api/file/")[1].split("/").slice(1).join("/");
  }
  // Legacy local path: /uploads/<folder>/<key>
  if (urlOrKey.startsWith("/uploads/")) {
    return urlOrKey.split("/").pop() || urlOrKey;
  }
  // Full URL — take the last path segment.
  if (urlOrKey.startsWith("http")) {
    return urlOrKey.split("?")[0].split("/").pop() || urlOrKey;
  }
  // Bare key — return as-is.
  return urlOrKey;
}

/** Given a stored URL/path, detect which bucket it belongs to. */
export function detectBucket(urlOrPath: string): StorageBucket | null {
  const lower = urlOrPath.toLowerCase();
  if (lower.includes("prescription")) return "prescriptions";
  if (lower.includes("payment") || lower.includes("screenshot")) return "payments";
  if (lower.includes("brand")) return "brands";
  if (lower.includes("categor")) return "categories";
  if (lower.includes("qr")) return "qr-codes";
  if (lower.includes("product")) return "products";
  if (lower.includes("store") || lower.includes("logo")) return "store";
  return null;
}

/** Validate an image File (throws StorageError on invalid). Returns the MIME. */
export function validateImageFile(file: File): string {
  return validateImage(file);
}

/** Check if storage is running in cloud (Supabase) mode. */
export function isCloudStorage(): boolean {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Read a private-bucket file for streaming via the proxy endpoint.
 * - Cloud mode: returns a signed URL (the proxy redirects to it).
 * - Dev mode: returns the local file Buffer + content type.
 */
export async function readPrivateFile(
  bucket: StorageBucket,
  key: string
): Promise<{ type: "buffer"; data: Buffer; contentType: string } | { type: "redirect"; url: string }> {
  if (isCloudStorage()) {
    const url = await storage.getSignedUrl(bucket, key, 300); // 5-min signed URL
    return { type: "redirect", url };
  }
  // Dev mode — read from local filesystem.
  const dirMap: Record<StorageBucket, string> = {
    products: "products",
    brands: "brands",
    categories: "categories",
    "qr-codes": "qr",
    store: "store",
    prescriptions: "prescriptions",
    payments: "payments",
  };
  const fullPath = path.join(process.cwd(), "public", "uploads", dirMap[bucket], key);
  const data = await readFile(fullPath);
  const ext = key.split(".").pop()?.toLowerCase() || "";
  const contentType =
    ext === "png" ? "image/png" :
    ext === "webp" ? "image/webp" :
    ext === "gif" ? "image/gif" : "image/jpeg";
  return { type: "buffer", data, contentType };
}
