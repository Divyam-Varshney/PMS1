const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: { db: { url: "postgresql://postgres.zdorfwdodujapdqklcnz:Divyam@745302PMS@aws-1-ap-south-1.pooler.supabase.com:5432/postgres" } },
});
(async () => {
  const hb = await prisma.healthBundle.deleteMany({});
  console.log(`Deleted ${hb.count} health bundles`);
  console.log(`Products: ${await prisma.product.count()}`);
  console.log(`Brands: ${await prisma.brand.count()}`);
  console.log(`HealthBundles: ${await prisma.healthBundle.count()}`);
  console.log(`Categories (preserved): ${await prisma.category.count()}`);
  await prisma.$disconnect();
})();
