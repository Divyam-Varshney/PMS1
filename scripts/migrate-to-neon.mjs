// ============================================================================
// Complete Supabase → Neon Migration Script (v2 — fixed Prisma 6 compat)
// ============================================================================

import { PrismaClient } from '@prisma/client';

const SUPABASE_URL = "postgresql://postgres.zdorfwdodujapdqklcnz:Divyam@745302PMS@aws-1-ap-south-1.pooler.supabase.com:5432/postgres";
const NEON_URL = "postgresql://neondb_owner:npg_EqesD1IbXiP0@ep-wispy-frog-azxkuo88-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?sslmode=require";

const source = new PrismaClient({ datasources: { db: { url: SUPABASE_URL } }, log: ['error'] });
const target = new PrismaClient({ datasources: { db: { url: NEON_URL } }, log: ['error'] });

// Tables in dependency order (parents first)
const TABLES = [
  'admin', 'customer', 'category', 'brand', 'product',
  'productImage', 'productRelationship', 'paymentMethod', 'deliveryZone',
  'deal', 'voucher', 'voucherUsage', 'setting',
  'cartItem', 'wishlistItem', 'review',
  'order', 'orderItem', 'orderNote',
  'prescription', 'manualRequest', 'stockSubscription',
  'medicineReminder', 'refillReminder',
  'campaign', 'offer', 'notificationLog', 'newsletterSubscriber', 'errorLog',
];

async function migrate() {
  console.log('=== Step 1: Read all data from Supabase ===\n');
  const data = {};
  for (const table of TABLES) {
    try {
      const rows = await source[table].findMany();
      data[table] = rows;
      console.log(`  ${table}: ${rows.length} records`);
    } catch (e) {
      console.log(`  ${table}: SKIP (${e.message.slice(0, 80)})`);
      data[table] = [];
    }
  }

  console.log('\n=== Step 2: Insert all data into Neon ===\n');
  for (const table of TABLES) {
    const rows = data[table];
    if (!rows || rows.length === 0) {
      console.log(`  ${table}: 0 records (skip)`);
      continue;
    }
    try {
      await target[table].deleteMany({});
      const BATCH = 50;
      let inserted = 0;
      for (let i = 0; i < rows.length; i += BATCH) {
        const batch = rows.slice(i, i + BATCH);
        await target[table].createMany({ data: batch, skipDuplicates: true });
        inserted += batch.length;
      }
      console.log(`  ${table}: ${inserted} records inserted ✓`);
    } catch (e) {
      console.log(`  ${table}: ERROR — ${e.message.slice(0, 120)}`);
    }
  }

  console.log('\n=== Step 3: Verify row counts ===\n');
  let allMatch = true;
  for (const table of TABLES) {
    const sourceCount = data[table]?.length || 0;
    try {
      const targetCount = await target[table].count();
      const match = sourceCount === targetCount;
      if (!match) allMatch = false;
      console.log(`  ${table}: ${sourceCount} → ${targetCount} ${match ? '✓' : '✗ MISMATCH'}`);
    } catch (e) {
      console.log(`  ${table}: ${sourceCount} → ERROR`);
    }
  }

  console.log('\n=== Migration ' + (allMatch ? 'COMPLETE ✓' : 'HAS MISMATCHES ✗') + ' ===');
  await source.$disconnect();
  await target.$disconnect();
  process.exit(allMatch ? 0 : 1);
}

migrate().catch((e) => { console.error('Migration failed:', e); process.exit(1); });
