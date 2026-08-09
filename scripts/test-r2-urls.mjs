import { db } from '../src/lib/db.ts';

async function testUrl(url) {
  try {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10000) });
    return { status: res.status, ok: res.ok, contentType: res.headers.get('content-type'), size: res.headers.get('content-length') };
  } catch (e) {
    return { status: 0, ok: false, error: e.message.slice(0, 100) };
  }
}

// Get all distinct image URLs from product images
const imgs = await db.productImage.findMany({ take: 20, orderBy: { createdAt: 'desc' }, select: { imagePath: true, originalName: true, createdAt: true, mimeType: true } });
console.log(`\n=== Testing ${imgs.length} most recent product image URLs ===\n`);

let ok = 0, fail = 0;
for (const img of imgs) {
  const result = await testUrl(img.imagePath);
  const status = result.ok ? '✓ OK' : '✗ FAIL';
  console.log(`${status} ${result.status} | ${img.imagePath.slice(0, 95)}...`);
  if (result.ok) ok++; else fail++;
}
console.log(`\nSummary: ${ok} OK, ${fail} FAIL out of ${imgs.length}`);

// Also check: are URLs pointing to R2 or somewhere else?
const urlPatterns = {};
for (const img of imgs) {
  try {
    const u = new URL(img.imagePath);
    urlPatterns[u.host] = (urlPatterns[u.host] || 0) + 1;
  } catch {}
}
console.log('\nURL host distribution:');
for (const [host, count] of Object.entries(urlPatterns)) {
  console.log(`  ${host}: ${count}`);
}

// Check brand logos
const brands = await db.brand.findMany({ where: { logo: { not: null } }, take: 5, select: { name: true, logo: true } });
console.log(`\n=== Testing ${brands.length} brand logos ===`);
for (const b of brands) {
  const result = await testUrl(b.logo);
  console.log(`${result.ok ? '✓' : '✗'} ${result.status} | ${b.name} | ${b.logo.slice(0, 80)}...`);
}

process.exit(0);
