import { db } from '../src/lib/db.ts';

// 1. Check ALL product images - how many point to R2 vs local vs other
const allImgs = await db.productImage.findMany({ select: { imagePath: true, createdAt: true } });
console.log(`=== Total product images: ${allImgs.length} ===`);

let r2Count = 0, localCount = 0, otherCount = 0;
const localImgs = [];
const otherImgs = [];
for (const img of allImgs) {
  if (img.imagePath.includes('r2.dev') || img.imagePath.includes('cloudflarestorage.com')) {
    r2Count++;
  } else if (img.imagePath.startsWith('/uploads/') || img.imagePath.startsWith('/api/file/')) {
    localCount++;
    localImgs.push(img);
  } else {
    otherCount++;
    otherImgs.push(img);
  }
}
console.log(`  R2 URLs: ${r2Count}`);
console.log(`  Local paths: ${localCount}`);
console.log(`  Other: ${otherCount}`);

if (localImgs.length > 0) {
  console.log(`\n=== Local-path images (NOT in R2) ===`);
  for (const img of localImgs.slice(0, 10)) {
    console.log(`  ${img.imagePath} (created: ${img.createdAt.toISOString()})`);
  }
}
if (otherImgs.length > 0) {
  console.log(`\n=== Other-path images ===`);
  for (const img of otherImgs.slice(0, 10)) {
    console.log(`  ${img.imagePath} (created: ${img.createdAt.toISOString()})`);
  }
}

// 2. Check product.primaryImage field (denormalized cache)
const products = await db.product.findMany({ where: { primaryImage: { not: null } }, select: { id: true, name: true, primaryImage: true } });
console.log(`\n=== Product.primaryImage field: ${products.length} products ===`);
let pR2 = 0, pLocal = 0, pOther = 0;
for (const p of products) {
  if (p.primaryImage.includes('r2.dev') || p.primaryImage.includes('cloudflarestorage.com')) pR2++;
  else if (p.primaryImage.startsWith('/uploads/') || p.primaryImage.startsWith('/api/file/')) pLocal++;
  else pOther++;
}
console.log(`  R2: ${pR2}, Local: ${pLocal}, Other: ${pOther}`);

// 3. Check brand logos
const brands = await db.brand.findMany({ where: { logo: { not: null } }, select: { name: true, logo: true } });
console.log(`\n=== Brand logos: ${brands.length} ===`);
for (const b of brands) {
  const isR2 = b.logo.includes('r2.dev') || b.logo.includes('cloudflarestorage.com');
  console.log(`  ${isR2 ? '✓ R2' : '✗ OTHER'} | ${b.name} | ${b.logo.slice(0, 80)}`);
}

// 4. Check category images
const cats = await db.category.findMany({ where: { image: { not: null } }, select: { name: true, image: true } });
console.log(`\n=== Category images: ${cats.length} ===`);
for (const c of cats) {
  const isR2 = c.image.includes('r2.dev') || c.image.includes('cloudflarestorage.com');
  console.log(`  ${isR2 ? '✓ R2' : '✗ OTHER'} | ${c.name} | ${c.image.slice(0, 80)}`);
}

// 5. Check hero settings
const heroSetting = await db.setting.findUnique({ where: { key: 'home.hero' } });
if (heroSetting) {
  const hero = typeof heroSetting.value === 'string' ? JSON.parse(heroSetting.value) : heroSetting.value;
  console.log(`\n=== Hero settings ===`);
  console.log('  heroImage:', hero.heroImage || hero.image || '(none)');
}

process.exit(0);
