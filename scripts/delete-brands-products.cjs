const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: {
    db: { url: "postgresql://postgres.zdorfwdodujapdqklcnz:Divyam@745302PMS@aws-1-ap-south-1.pooler.supabase.com:5432/postgres" },
  },
});

async function del() {
  console.log("Deleting ProductImage...");
  const pimg = await prisma.productImage.deleteMany({});
  console.log(`  ✓ Deleted ${pimg.count} product images`);

  console.log("Deleting Deal...");
  const deal = await prisma.deal.deleteMany({});
  console.log(`  ✓ Deleted ${deal.count} deals`);

  console.log("Deleting Product...");
  const prod = await prisma.product.deleteMany({});
  console.log(`  ✓ Deleted ${prod.count} products`);

  console.log("Deleting Brand...");
  const brand = await prisma.brand.deleteMany({});
  console.log(`  ✓ Deleted ${brand.count} brands`);

  console.log("Deleting HealthBundle (references products)...");
  const hb = await prisma.healthBundle.deleteMany({});
  console.log(`  ✓ Deleted ${hb.count} health bundles`);

  console.log("\n📊 Verification:");
  console.log(`  Products: ${await prisma.product.count()}`);
  console.log(`  Brands: ${await prisma.brand.count()}`);
  console.log(`  HealthBundles: ${await prisma.healthBundle.count()}`);
  console.log(`  Categories (preserved): ${await prisma.category.count()}`);
  console.log("\n✅ Done!");
  await prisma.$disconnect();
}

del().catch((e) => { console.error("Error:", e.message); prisma.$disconnect(); process.exit(1); });
