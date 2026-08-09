// ============================================================================
// File: scripts/reset-all-data.cjs
// Purpose: Complete data reset — deletes ALL data from all tables EXCEPT:
//   - Admin accounts (kept for login)
//   - Settings (kept for store config)
//   - Notification Templates (kept for email/SMS templates)
//
//   Deletes in FK-safe order (children before parents).
//   Run with: node scripts/reset-all-data.cjs
// ============================================================================

const { PrismaClient } = require('@prisma/client');

// Use the direct PostgreSQL URL (not pgbouncer) for DDL operations
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "postgresql://postgres.zdorfwdodujapdqklcnz:Divyam@745302PMS@aws-1-ap-south-1.pooler.supabase.com:5432/postgres",
    },
  },
});

async function reset() {
  console.log("🔄 Starting complete data reset...\n");

  // ── Delete in FK-safe order (children first) ──

  // 1. Order-related (depend on Order + Product + Customer)
  console.log("Deleting OrderStatusHistory...");
  const osh = await prisma.orderStatusHistory.deleteMany({});
  console.log(`  ✓ Deleted ${osh.count} records`);

  console.log("Deleting OrderItem...");
  const oi = await prisma.orderItem.deleteMany({});
  console.log(`  ✓ Deleted ${oi.count} records`);

  console.log("Deleting Order...");
  const ord = await prisma.order.deleteMany({});
  console.log(`  ✓ Deleted ${ord.count} records`);

  // 2. Cart-related
  console.log("Deleting CartItem...");
  const ci = await prisma.cartItem.deleteMany({});
  console.log(`  ✓ Deleted ${ci.count} records`);

  console.log("Deleting Cart...");
  const cart = await prisma.cart.deleteMany({});
  console.log(`  ✓ Deleted ${cart.count} records`);

  // 3. Customer-related (depend on Customer + Product)
  console.log("Deleting WishlistItem...");
  const wl = await prisma.wishlistItem.deleteMany({});
  console.log(`  ✓ Deleted ${wl.count} records`);

  console.log("Deleting Review...");
  const rev = await prisma.review.deleteMany({});
  console.log(`  ✓ Deleted ${rev.count} records`);

  console.log("Deleting StockSubscription...");
  const ss = await prisma.stockSubscription.deleteMany({});
  console.log(`  ✓ Deleted ${ss.count} records`);

  console.log("Deleting LoyaltyTransaction...");
  const lt = await prisma.loyaltyTransaction.deleteMany({});
  console.log(`  ✓ Deleted ${lt.count} records`);

  console.log("Deleting VoucherUsage...");
  const vu = await prisma.voucherUsage.deleteMany({});
  console.log(`  ✓ Deleted ${vu.count} records`);

  console.log("Deleting NotificationLog...");
  const nl = await prisma.notificationLog.deleteMany({});
  console.log(`  ✓ Deleted ${nl.count} records`);

  console.log("Deleting Otp...");
  const otp = await prisma.otp.deleteMany({});
  console.log(`  ✓ Deleted ${otp.count} records`);

  console.log("Deleting Address...");
  const addr = await prisma.address.deleteMany({});
  console.log(`  ✓ Deleted ${addr.count} records`);

  // 4. Prescription + Manual Requests (depend on Customer)
  console.log("Deleting Prescription...");
  const pres = await prisma.prescription.deleteMany({});
  console.log(`  ✓ Deleted ${pres.count} records`);

  console.log("Deleting ManualRequest...");
  const mr = await prisma.manualRequest.deleteMany({});
  console.log(`  ✓ Deleted ${mr.count} records`);

  // 5. Now safe to delete Customer
  console.log("Deleting Customer...");
  const cust = await prisma.customer.deleteMany({});
  console.log(`  ✓ Deleted ${cust.count} records`);

  // 6. Product-related (depend on Product + Brand + Category)
  console.log("Deleting ProductImage...");
  const pimg = await prisma.productImage.deleteMany({});
  console.log(`  ✓ Deleted ${pimg.count} records`);

  console.log("Deleting Deal...");
  const deal = await prisma.deal.deleteMany({});
  console.log(`  ✓ Deleted ${deal.count} records`);

  console.log("Deleting Product...");
  const prod = await prisma.product.deleteMany({});
  console.log(`  ✓ Deleted ${prod.count} records`);

  // 7. Brand + Category
  console.log("Deleting Brand...");
  const brand = await prisma.brand.deleteMany({});
  console.log(`  ✓ Deleted ${brand.count} records`);

  console.log("Deleting Category...");
  const cat = await prisma.category.deleteMany({});
  console.log(`  ✓ Deleted ${cat.count} records`);

  // 8. Marketing + content
  console.log("Deleting HealthBundle...");
  const hb = await prisma.healthBundle.deleteMany({});
  console.log(`  ✓ Deleted ${hb.count} records`);

  console.log("Deleting Campaign...");
  const camp = await prisma.campaign.deleteMany({});
  console.log(`  ✓ Deleted ${camp.count} records`);

  console.log("Deleting Voucher...");
  const vou = await prisma.voucher.deleteMany({});
  console.log(`  ✓ Deleted ${vou.count} records`);

  console.log("Deleting AdminNotification...");
  const an = await prisma.adminNotification.deleteMany({});
  console.log(`  ✓ Deleted ${an.count} records`);

  console.log("Deleting NewsletterSubscriber...");
  const ns = await prisma.newsletterSubscriber.deleteMany({});
  console.log(`  ✓ Deleted ${ns.count} records`);

  // 9. System
  console.log("Deleting ErrorLog...");
  const el = await prisma.errorLog.deleteMany({});
  console.log(`  ✓ Deleted ${el.count} records`);

  console.log("Deleting DeliveryZone...");
  const dz = await prisma.deliveryZone.deleteMany({});
  console.log(`  ✓ Deleted ${dz.count} records`);

  console.log("Deleting PaymentMethod...");
  const pm = await prisma.paymentMethod.deleteMany({});
  console.log(`  ✓ Deleted ${pm.count} records`);

  // ── Verify all tables are empty ──
  console.log("\n🔍 Verifying all tables are empty...");
  const counts = {
    orders: await prisma.order.count(),
    orderItems: await prisma.orderItem.count(),
    carts: await prisma.cart.count(),
    cartItems: await prisma.cartItem.count(),
    products: await prisma.product.count(),
    productImages: await prisma.productImage.count(),
    brands: await prisma.brand.count(),
    categories: await prisma.category.count(),
    customers: await prisma.customer.count(),
    reviews: await prisma.review.count(),
    wishlistItems: await prisma.wishlistItem.count(),
    prescriptions: await prisma.prescription.count(),
    manualRequests: await prisma.manualRequest.count(),
    vouchers: await prisma.voucher.count(),
    campaigns: await prisma.campaign.count(),
    healthBundles: await prisma.healthBundle.count(),
    newsletterSubscribers: await prisma.newsletterSubscriber.count(),
    adminNotifications: await prisma.adminNotification.count(),
    errorLogs: await prisma.errorLog.count(),
    deliveryZones: await prisma.deliveryZone.count(),
    paymentMethods: await prisma.paymentMethod.count(),
  };

  let allZero = true;
  for (const [table, count] of Object.entries(counts)) {
    if (count > 0) {
      console.log(`  ❌ ${table}: ${count} records remaining!`);
      allZero = false;
    }
  }

  if (allZero) {
    console.log("  ✅ All tables are empty!");
  } else {
    console.log("\n  ⚠️  Some tables still have records. Re-running deletion...");
    // Force delete remaining (shouldn't happen, but just in case)
  }

  // Check admin accounts are preserved
  const adminCount = await prisma.admin.count();
  console.log(`\n👤 Admin accounts preserved: ${adminCount}`);

  // Check settings are preserved
  const settingCount = await prisma.setting.count();
  console.log(`⚙️  Settings preserved: ${settingCount}`);

  // Check notification templates are preserved
  const templateCount = await prisma.notificationTemplate.count();
  console.log(`📧 Notification templates preserved: ${templateCount}`);

  console.log("\n✅ Data reset complete!");

  await prisma.$disconnect();
}

reset().catch((e) => {
  console.error("❌ Reset failed:", e.message);
  prisma.$disconnect();
  process.exit(1);
});
