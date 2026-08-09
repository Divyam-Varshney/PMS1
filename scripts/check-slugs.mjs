import { db } from '../src/lib/db.ts';
const products = await db.product.findMany({ take: 15, select: { name: true, slug: true }, orderBy: { name: 'asc' } });
console.log('=== Current product slugs ===');
for (const p of products) {
  console.log('  /products/' + p.slug);
  console.log('    name: ' + p.name.slice(0, 70));
}
console.log('\n=== Slug length stats ===');
const allProducts = await db.product.findMany({ select: { slug: true } });
const lengths = allProducts.map(p => p.slug.length);
console.log('  Total products:', allProducts.length);
console.log('  Min slug length:', Math.min(...lengths));
console.log('  Max slug length:', Math.max(...lengths));
console.log('  Avg slug length:', Math.round(lengths.reduce((a,b) => a+b, 0) / lengths.length));
console.log('  Slugs > 60 chars:', lengths.filter(l => l > 60).length);
console.log('  Slugs > 100 chars:', lengths.filter(l => l > 100).length);
process.exit(0);
