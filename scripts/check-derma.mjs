import { db } from '../src/lib/db.ts';
const derma = await db.product.findMany({
  where: { name: { contains: 'Derma Co', mode: 'insensitive' } },
  select: { id: true, name: true, slug: true }
});
console.log('=== Derma Co products ===');
for (const p of derma) {
  console.log('  slug (' + p.slug.length + ' chars): ' + p.slug);
  console.log('  name: ' + p.name);
  console.log('');
}
process.exit(0);
