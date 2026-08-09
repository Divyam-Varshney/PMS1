import { db } from '../src/lib/db.ts';
const p = await db.product.findFirst({
  where: { name: { contains: 'Derma Co', mode: 'insensitive' } },
  select: { name: true, slug: true }
});
console.log('Full name:', p.name);
console.log('Slug:', p.slug);
console.log('Name length:', p.name.length);
// Check what separator is used
const separators = ['|', '—', ':', ','];
for (const s of separators) {
  if (p.name.includes(s)) console.log(`Has separator "${s}" at index ${p.name.indexOf(s)}`);
}
process.exit(0);
