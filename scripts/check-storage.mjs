import { db } from '../src/lib/db.ts';
const setting = await db.setting.findUnique({ where: { key: 'storage.config' } });
if (!setting) {
  console.log('NO storage.config setting found in DB!');
} else {
  const cfg = typeof setting.value === 'string' ? JSON.parse(setting.value) : setting.value;
  console.log('=== STORAGE CONFIG ===');
  console.log('provider:', cfg.provider);
  console.log('enabled:', cfg.enabled);
  console.log('pathPrefix:', cfg.pathPrefix);
  if (cfg.s3) {
    console.log('--- S3 ---');
    console.log('bucket:', cfg.s3.bucket);
    console.log('region:', cfg.s3.region);
    console.log('endpoint:', cfg.s3.endpoint);
    console.log('accessKey:', cfg.s3.accessKey ? cfg.s3.accessKey.slice(0,8) + '...' : '(empty)');
    console.log('secretKey:', cfg.s3.secretKey ? '***' + cfg.s3.secretKey.slice(-4) : '(empty)');
    console.log('publicBaseUrl:', cfg.s3.publicBaseUrl);
    console.log('customDomain:', cfg.s3.customDomain);
    console.log('forcePathStyle:', cfg.s3.forcePathStyle);
  }
}
// Also check a sample product image
const sample = await db.productImage.findFirst({ where: { isPrimary: true }, select: { imagePath: true, originalName: true, productId: true }, orderBy: { createdAt: 'desc' } });
console.log('\n=== SAMPLE PRODUCT IMAGE (most recent primary) ===');
if (sample) {
  console.log('productId:', sample.productId);
  console.log('originalName:', sample.originalName);
  console.log('imagePath (stored URL):', sample.imagePath);
} else {
  console.log('No product images found');
}
process.exit(0);
