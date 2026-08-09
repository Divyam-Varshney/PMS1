import { db } from '../src/lib/db.ts';
const products = await db.product.findMany({
  select: { id: true, name: true, slug: true },
  orderBy: { name: 'asc' }
});
console.log(`Total products: ${products.length}\n`);
console.log('=== Current slugs (sample 20) ===');
for (const p of products.slice(0, 20)) {
  console.log(`  ${p.slug}`);
  console.log(`    name: ${p.name.slice(0, 70)}`);
}
console.log('\n=== Slugs that need improvement ===');
for (const p of products) {
  // Check for slugs that are too long, have "percent" in them, or have redundant words
  if (p.slug.length > 50 || p.slug.includes('percent') || p.slug.includes('10-') || p.slug.includes('5-')) {
    console.log(`  [${p.slug.length} chars] ${p.slug}`);
    console.log(`    name: ${p.name.slice(0, 80)}`);
  }
}
process.exit(0);
