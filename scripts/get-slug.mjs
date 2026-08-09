import { db } from '../src/lib/db.ts';
const dolo = await db.product.findFirst({ where: { name: { contains: 'Dolo 650', mode: 'insensitive' } }, select: { name: true, slug: true } });
console.log('name:', dolo?.name);
console.log('slug:', dolo?.slug);
process.exit(0);
