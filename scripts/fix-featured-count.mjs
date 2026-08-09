import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
// Only keep the first 10 by displayOrder, unfeature the rest
const featured = await db.brand.findMany({ where: { isFeaturedOnHomepage: true }, orderBy: { displayOrder: 'asc' } });
console.log(`Currently featured: ${featured.length}`);
// Keep first 10, unfeature the rest
const toKeep = featured.slice(0, 10).map(b => b.id);
const toRemove = featured.filter(b => !toKeep.includes(b.id));
for (const b of toRemove) {
  await db.brand.update({ where: { id: b.id }, data: { isFeaturedOnHomepage: false } });
  console.log(`  Unfeatured: ${b.name}`);
}
const final = await db.brand.findMany({ where: { isFeaturedOnHomepage: true }, orderBy: { displayOrder: 'asc' } });
console.log(`\nFinal featured: ${final.length}`);
for (let i = 0; i < final.length; i++) {
  console.log(`  [${i}] ${final[i].name}`);
}
await db.$disconnect();
process.exit(0);
