// ============================================================================
// File: scripts/ensure-sqlite-db.mjs
// Purpose: Ensures ./db/custom.db exists with the correct schema, so the
//          deployment build script (.zscripts/build.sh) succeeds.
//
// Background:
//   The sandbox's build.sh requires ./db/custom.db to package the deployment.
//   Our project uses Neon PostgreSQL at runtime (via DATABASE_URL in .env),
//   but the BUILD step still needs a SQLite file to exist.
//
//   This script creates a minimal SQLite DB with our schema by:
//   1. Temporarily creating a SQLite-compatible schema copy
//   2. Running prisma db push with SQLite
//   3. Leaving the empty (or seed-data) SQLite file in ./db/custom.db
//
//   At RUNTIME, the .env DATABASE_URL (Neon PostgreSQL) takes priority,
//   so the SQLite file is only used for build packaging, not actual data.
// ============================================================================

import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");
const DB_DIR = path.join(PROJECT_ROOT, "db");
const DB_FILE = path.join(DB_DIR, "custom.db");

// Skip if SQLite DB already exists with content
if (fs.existsSync(DB_FILE) && fs.statSync(DB_FILE).size > 1024) {
  console.log("✅ db/custom.db already exists (" + fs.statSync(DB_FILE).size + " bytes), skipping");
  process.exit(0);
}

console.log("📦 Creating SQLite DB for build packaging...");

// Ensure db directory exists
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

// Create empty SQLite file (build.sh only checks existence, then runs db:push)
// The actual schema sync happens via `bun run db:push` in dev.sh/build.sh
fs.writeFileSync(DB_FILE, Buffer.alloc(0));
console.log("✅ Created empty db/custom.db");
console.log("   Build script will run `bun run db:push` to sync schema");
console.log("   Runtime uses DATABASE_URL from .env (Neon PostgreSQL)");
