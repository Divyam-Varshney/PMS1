import { S3Client, ListObjectsV2Command, HeadBucketCommand } from '@aws-sdk/client-s3';
import { getStorageConfig } from '../src/lib/storage/index.ts';

const config = await getStorageConfig();
console.log('=== R2 Bucket Direct Access Test ===');
console.log('Bucket:', config.s3.bucket);
console.log('Endpoint:', config.s3.endpoint);
console.log('Region:', config.s3.region);

const client = new S3Client({
  region: config.s3.region || 'auto',
  endpoint: config.s3.endpoint,
  credentials: {
    accessKeyId: config.s3.accessKey,
    secretAccessKey: config.s3.secretKey,
  },
  forcePathStyle: config.s3.forcePathStyle ?? true,
});

// 1. Test bucket access
try {
  await client.send(new HeadBucketCommand({ Bucket: config.s3.bucket }));
  console.log('✓ Bucket exists and is accessible');
} catch (e) {
  console.log('✗ Bucket access failed:', e.message);
}

// 2. List objects
try {
  const res = await client.send(new ListObjectsV2Command({
    Bucket: config.s3.bucket,
    MaxKeys: 50,
  }));
  console.log(`\n=== Objects in bucket "${config.s3.bucket}" ===`);
  console.log('Total objects (KeyCount):', res.KeyCount);
  console.log('IsTruncated:', res.IsTruncated);
  if (res.Contents) {
    console.log(`\nFirst ${res.Contents.length} objects:`);
    for (const obj of res.Contents) {
      console.log(`  ${obj.Key} | ${obj.Size} bytes | ${obj.LastModified?.toISOString()}`);
    }
  } else {
    console.log('NO OBJECTS FOUND in bucket!');
  }
} catch (e) {
  console.log('✗ List objects failed:', e.message);
}

process.exit(0);
