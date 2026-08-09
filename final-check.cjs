const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: { db: { url: "postgresql://postgres.zdorfwdodujapdqklcnz:Divyam@745302PMS@aws-1-ap-south-1.pooler.supabase.com:5432/postgres" } },
});
(async () => {
  console.log("📊 Final Database State:");
  console.log(`  Products: ${await prisma.product.count()}`);
  console.log(`  Brands: ${await prisma.brand.count()}`);
  console.log(`  Categories: ${await prisma.category.count()}`);
  console.log(`  HealthBundles: ${await prisma.healthBundle.count()}`);
  console.log(`  ProductImages: ${await prisma.productImage.count()}`);
  console.log(`  DeliveryZones: ${await prisma.deliveryZone.count()}`);
  console.log(`  PaymentMethods: ${await prisma.paymentMethod.count()}`);
  console.log(`  Vouchers: ${await prisma.voucher.count()}`);
  await prisma.$disconnect();
})();
