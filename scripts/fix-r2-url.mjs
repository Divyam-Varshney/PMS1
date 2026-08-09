import { PrismaClient } from "@prisma/client";
import crypto from "crypto";

// Use the hardcoded Neon fallback (matches with-env.mjs)
const DATABASE_URL = "postgresql://neondb_owner:npg_EqesD1IbXiP0@ep-wispy-frog-azxkuo88-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?pgbouncer=true";
process.env.DATABASE_URL = DATABASE_URL;

const db = new PrismaClient();

try {
  // Find all storage-related settings
  const settings = await db.setting.findMany({
    where: { key: { contains: "s3" } },
    select: { key: true, value: true },
  });
  console.log("Current s3 settings:");
  for (const s of settings) {
    const display = s.key.includes("secret") || s.key.includes("key")
      ? "[REDACTED]"
      : (s.value || "").substring(0, 100);
    console.log(`  ${s.key} = ${display}`);
  }

  // Specifically check publicBaseUrl
  const pubUrl = await db.setting.findUnique({ where: { key: "s3.publicBaseUrl" } });
  console.log("\ns3.publicBaseUrl:", pubUrl?.value || "(not set)");

  // The known-good URL pattern from earlier worklogs
  const goodUrl = "https://pub-70a3f2a862a64331873f4c0478c70f94.r2.dev";
  const badUrl = "https://pub-620eb8e48a314b069182e1c54b667af9.r2.dev";

  if (pubUrl?.value && pubUrl.value.includes("pub-620eb8e4")) {
    console.log("\n⚠️  Detected broken R2 URL — fixing...");
    await db.setting.update({
      where: { key: "s3.publicBaseUrl" },
      data: { value: goodUrl },
    });
    console.log("✅ Updated s3.publicBaseUrl to:", goodUrl);
  } else if (pubUrl?.value && pubUrl.value.includes("pub-70a3f2a8")) {
    console.log("\n✅ s3.publicBaseUrl is already the good URL");
  } else {
    console.log("\n⚠️  Unexpected URL — leaving as-is");
  }

  // Check customDomain too
  const customDomain = await db.setting.findUnique({ where: { key: "s3.customDomain" } });
  console.log("s3.customDomain:", customDomain?.value || "(not set)");
} catch (e) {
  console.error("Error:", e.message);
} finally {
  await db.$disconnect();
}
