// Make .env persistent with the correct Neon DB URL.
import fs from "fs";

const NEON_URL = "postgresql://neondb_owner:npg_EqesD1IbXiP0@ep-wispy-frog-azxkuo88-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?pgbouncer=true";
const NEON_DIRECT = "postgresql://neondb_owner:npg_EqesD1IbXiP0@ep-wispy-frog-azxkuo88.c-3.ap-southeast-1.aws.neon.tech/neondb";

const envPath = "/home/z/my-project/.env";
let env = fs.readFileSync(envPath, "utf8");

// Replace DATABASE_URL if it's SQLite
env = env.replace(
  /^DATABASE_URL=.*$/m,
  `DATABASE_URL="${NEON_URL}"`
);

// Replace DIRECT_URL if present
if (/^DIRECT_URL=/m.test(env)) {
  env = env.replace(/^DIRECT_URL=.*$/m, `DIRECT_URL="${NEON_DIRECT}"`);
} else {
  env += `\nDIRECT_URL="${NEON_DIRECT}"\n`;
}

fs.writeFileSync(envPath, env);
console.log("✅ .env updated with Neon PostgreSQL URL");
console.log("DATABASE_URL line:", env.match(/^DATABASE_URL=.*$/m)?.[0]?.substring(0, 80) + "...");
