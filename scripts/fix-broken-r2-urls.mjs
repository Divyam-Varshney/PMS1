// Fix script: replace the broken R2 public URL with the working one across
// all DB tables that store image URLs.
import { PrismaClient } from "@prisma/client";
process.env.DATABASE_URL = "postgresql://neondb_owner:npg_EqesD1IbXiP0@ep-wispy-frog-azxkuo88-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?pgbouncer=true";
const db = new PrismaClient();

const BROKEN = "pub-620eb8e48a314b069182e1c54b667af9";
const GOOD = "pub-70a3f2a862a64331873f4c0478c70f94";

try {
  console.log(`Replacing "${BROKEN}" → "${GOOD}" across DB...\n`);

  // 1. Products.primaryImage (per-row update for string replace)
  const products = await db.product.findMany({
    where: { primaryImage: { contains: BROKEN } },
    select: { id: true, primaryImage: true },
  });
  for (const p of products) {
    const newUrl = p.primaryImage.replace(new RegExp(BROKEN, "g"), GOOD);
    await db.product.update({ where: { id: p.id }, data: { primaryImage: newUrl } });
  }
  console.log(`✓ Products.primaryImage: ${products.length} rows updated`);

  // 2. Products.galleryImages (JSON-encoded array)
  const galleryProducts = await db.product.findMany({
    where: { galleryImages: { contains: BROKEN } },
    select: { id: true, galleryImages: true },
  });
  for (const p of galleryProducts) {
    if (!p.galleryImages) continue;
    const newGallery = p.galleryImages.replace(new RegExp(BROKEN, "g"), GOOD);
    await db.product.update({ where: { id: p.id }, data: { galleryImages: newGallery } });
  }
  console.log(`✓ Products.galleryImages: ${galleryProducts.length} rows updated`);

  // 3. ProductImage.imagePath (raw SQL for REPLACE function)
  await db.$executeRaw`UPDATE "ProductImage" SET "imagePath" = REPLACE("imagePath", ${BROKEN}, ${GOOD}) WHERE "imagePath" LIKE ${"%" + BROKEN + "%"}`;
  console.log(`✓ ProductImage.imagePath: updated via raw SQL`);

  // 4. Category.image
  await db.$executeRaw`UPDATE "Category" SET image = REPLACE(image, ${BROKEN}, ${GOOD}) WHERE image LIKE ${"%" + BROKEN + "%"}`;
  console.log(`✓ Category.image: updated`);

  // 5. Brand.logo + Brand.featuredImage + Brand.svgIcon
  await db.$executeRaw`UPDATE "Brand" SET logo = REPLACE(logo, ${BROKEN}, ${GOOD}) WHERE logo LIKE ${"%" + BROKEN + "%"}`;
  await db.$executeRaw`UPDATE "Brand" SET "featuredImage" = REPLACE("featuredImage", ${BROKEN}, ${GOOD}) WHERE "featuredImage" LIKE ${"%" + BROKEN + "%"}`;
  await db.$executeRaw`UPDATE "Brand" SET "svgIcon" = REPLACE("svgIcon", ${BROKEN}, ${GOOD}) WHERE "svgIcon" LIKE ${"%" + BROKEN + "%"}`;
  console.log(`✓ Brand.logo / featuredImage / svgIcon: updated`);

  // 6. Setting.value
  const settingRows = await db.setting.findMany({
    where: { value: { contains: BROKEN } },
    select: { key: true, value: true },
  });
  for (const s of settingRows) {
    const newVal = s.value.replace(new RegExp(BROKEN, "g"), GOOD);
    await db.setting.update({ where: { key: s.key }, data: { value: newVal } });
    console.log(`✓ Setting.${s.key}: updated`);
  }

  // 7. Offer.bannerImage — check if column exists first
  try {
    await db.$executeRaw`UPDATE "Offer" SET "bannerImage" = REPLACE("bannerImage", ${BROKEN}, ${GOOD}) WHERE "bannerImage" LIKE ${"%" + BROKEN + "%"}`;
    console.log(`✓ Offer.bannerImage: updated`);
  } catch (e) {
    console.log(`ℹ Offer.bannerImage: skipped (${e.message.substring(0, 80)})`);
  }

  // Verify
  const remaining = await db.product.count({
    where: { primaryImage: { contains: BROKEN } },
  });
  console.log(`\n✅ Done! Remaining products with broken URL: ${remaining}`);
} catch (e) {
  console.error("Error:", e.message);
} finally {
  await db.$disconnect();
}
