import { db } from '../src/lib/db.ts';

// Find Protinex and Monocef products
const products = await db.product.findMany({
  where: {
    OR: [
      { name: { contains: 'Protinex', mode: 'insensitive' } },
      { name: { contains: 'ProteinX', mode: 'insensitive' } },
      { name: { contains: 'Monocef', mode: 'insensitive' } },
    ]
  },
  select: { id: true, name: true, slug: true, primaryImage: true, createdAt: true, images: { select: { id: true, imagePath: true, originalName: true, isPrimary: true, createdAt: true } } }
});

console.log(`=== Found ${products.length} matching products ===\n`);
for (const p of products) {
  console.log(`Product: ${p.name}`);
  console.log(`  ID: ${p.id}`);
  console.log(`  primaryImage field: ${p.primaryImage || '(null)'}`);
  console.log(`  Images (${p.images.length}):`);
  for (const img of p.images) {
    const isR2 = img.imagePath.includes('r2.dev');
    console.log(`    ${isR2 ? '✓ R2' : '✗ OTHER'} | ${img.isPrimary ? '[PRIMARY]' : '        '} | ${img.originalName} | ${img.imagePath.slice(0, 90)}`);
  }
  console.log('');
}

process.exit(0);
