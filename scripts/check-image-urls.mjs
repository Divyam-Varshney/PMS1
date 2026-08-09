import { PrismaClient } from "@prisma/client";
process.env.DATABASE_URL = "postgresql://neondb_owner:npg_EqesD1IbXiP0@ep-wispy-frog-azxkuo88-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?pgbouncer=true";
const db = new PrismaClient();
try {
  // Sample products to check primaryImage URLs
  const products = await db.product.findMany({
    take: 5,
    select: { id: true, name: true, primaryImage: true },
  });
  console.log("Sample product image URLs:");
  for (const p of products) {
    console.log(`  ${p.name.substring(0, 40)} → ${p.primaryImage?.substring(0, 80) || "(null)"}`);
  }

  // Count how many products use the broken URL
  const broken = await db.product.count({
    where: { primaryImage: { contains: "pub-620eb8e48a314b069182e1c54b667af9" } },
  });
  const good = await db.product.count({
    where: { primaryImage: { contains: "pub-70a3f2a862a64331873f4c0478c70f94" } },
  });
  const other = await db.product.count({
    where: { 
      AND: [
        { primaryImage: { not: null } },
        { primaryImage: { not: { contains: "pub-70a3f2a862a64331873f4c0478c70f94" } } },
        { primaryImage: { not: { contains: "pub-620eb8e48a314b069182e1c54b667af9" } } },
      ]
    },
  });
  const nulls = await db.product.count({ where: { primaryImage: null } });
  console.log(`\nImage URL distribution:`);
  console.log(`  Broken (pub-620eb8e4): ${broken}`);
  console.log(`  Good   (pub-70a3f2a8): ${good}`);
  console.log(`  Other:                  ${other}`);
  console.log(`  Null:                   ${nulls}`);

  // Check product images table too
  const piBroken = await db.productImage.count({
    where: { imagePath: { contains: "pub-620eb8e48a314b069182e1c54b667af9" } },
  });
  const piGood = await db.productImage.count({
    where: { imagePath: { contains: "pub-70a3f2a862a64331873f4c0478c70f94" } },
  });
  console.log(`\nProductImage table:`);
  console.log(`  Broken: ${piBroken}`);
  console.log(`  Good:   ${piGood}`);

  // Check categories & brands
  const catBroken = await db.category.count({
    where: { image: { contains: "pub-620eb8e48a314b069182e1c54b667af9" } },
  });
  const catGood = await db.category.count({
    where: { image: { contains: "pub-70a3f2a862a64331873f4c0478c70f94" } },
  });
  console.log(`\nCategory table: broken=${catBroken}, good=${catGood}`);

  // Settings (logo, og image etc)
  const settings = await db.setting.findMany({
    where: { 
      OR: [
        { value: { contains: "pub-620eb8e48a314b069182e1c54b667af9" } },
        { value: { contains: "pub-70a3f2a862a64331873f4c0478c70f94" } },
      ]
    },
    select: { key: true, value: true },
  });
  console.log(`\nSettings with R2 URLs:`);
  for (const s of settings) {
    const matches = s.value.includes("pub-620eb8e48a314b069182e1c54b667af9") ? "BROKEN" : "good";
    console.log(`  ${s.key} → ${matches}`);
  }
} catch (e) {
  console.error("Error:", e.message);
} finally {
  await db.$disconnect();
}
