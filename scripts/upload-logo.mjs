import { storage } from '../src/lib/storage/index.ts';
import { readFileSync } from 'fs';
import { db } from '../src/lib/db.ts';

const logoPath = '/home/z/my-project/upload/file_00000000eaec81fa87e717f1cc6afe37.png';
const buffer = readFileSync(logoPath);
console.log('Logo size:', buffer.length, 'bytes');

// Upload to cloud storage
try {
  const result = await storage.upload('brands', buffer, {
    ownerId: 'branding',
    filename: 'pms-logo-' + Date.now() + '.png',
  });
  console.log('Uploaded to cloud:', result.url);

  // Store URL in settings
  await db.setting.upsert({
    where: { key: 'store.logo' },
    update: { value: JSON.stringify(result.url) },
    create: { key: 'store.logo', value: JSON.stringify(result.url), category: 'store' },
  });
  console.log('✓ store.logo saved to DB:', result.url);
} catch (e) {
  console.log('Cloud upload failed, using /logo.png:', e.message);
  await db.setting.upsert({
    where: { key: 'store.logo' },
    update: { value: JSON.stringify('/logo.png') },
    create: { key: 'store.logo', value: JSON.stringify('/logo.png'), category: 'store' },
  });
  console.log('✓ store.logo saved as /logo.png');
}

process.exit(0);
