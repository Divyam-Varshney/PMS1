import { db } from '../src/lib/db.ts';
const products = await db.product.findMany({
  where: { 
    OR: [
      { name: { contains: 'Derma Co', mode: 'insensitive' } },
      { name: { contains: '|', mode: 'insensitive' } },
    ]
  },
  select: { id: true, name: true, slug: true }
});
console.log(`=== Products with long names / marketing fluff (${products.length}) ===\n`);
for (const p of products) {
  console.log(`  slug (${p.slug.length} chars): ${p.slug}`);
  console.log(`  name: ${p.name.slice(0, 100)}`);
  console.log('');
}

// Also check all slug lengths
const all = await db.product.findMany({ select: { slug: true } });
const lengths = all.map(p => p.slug.length);
console.log(`=== Slug length stats ===`);
console.log(`  Total: ${all.length}`);
console.log(`  Min: ${Math.min(...lengths)} chars`);
console.log(`  Max: ${Math.max(...lengths)} chars`);
console.log(`  Avg: ${Math.round(lengths.reduce((a,b) => a+b, 0) / lengths.length)} chars`);
console.log(`  > 40 chars: ${lengths.filter(l => l > 40).length}`);
console.log(`  > 50 chars: ${lengths.filter(l => l > 50).length}`);

// Show the longest slugs
const sorted = all.sort((a, b) => b.slug.length - a.slug.length).slice(0, 5);
console.log(`\n=== Longest slugs ===`);
for (const p of sorted) {
  console.log(`  [${p.slug.length}] ${p.slug}`);
}
process.exit(0);
