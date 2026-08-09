// Restore the original Payment Methods and Delivery Zones from the seed file.
// Deletes the current minimal entries and recreates with full details:
// descriptions, icons, gateway config, proper active states, etc.

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: {
    db: { url: "postgresql://postgres.zdorfwdodujapdqklcnz:Divyam@745302PMS@aws-1-ap-south-1.pooler.supabase.com:5432/postgres" },
  },
});

async function restore() {
  // ── 1. Delete current payment methods + delivery zones ──
  console.log("Deleting current payment methods...");
  const delPm = await prisma.paymentMethod.deleteMany({});
  console.log(`  ✓ Deleted ${delPm.count} payment methods`);

  console.log("Deleting current delivery zones...");
  const delDz = await prisma.deliveryZone.deleteMany({});
  console.log(`  ✓ Deleted ${delDz.count} delivery zones`);

  // ── 2. Recreate delivery zones (from original seed) ──
  console.log("\nCreating delivery zones (original seed data)...");

  // Mathura City — fast delivery, low charge, 1-hour ETA
  await prisma.deliveryZone.create({
    data: {
      name: "Mathura City",
      localities: "Krishna Nagar\nHoli Gate\nMaholi Road\nMaholi Gaon\nDampier Nagar\nManas Nagar",
      pincodes: "281001,281004,281005,281006",
      charge: 20,
      freeAbove: 500,
      minOrder: 0,
      estimatedHours: 1,
      isActive: true,
      displayOrder: 1,
    },
  });
  console.log("  ✓ Mathura City — ₹20, free above ₹500, 1 hour ETA");

  // Vrindavan — nearby but slightly farther, 4-hour ETA
  await prisma.deliveryZone.create({
    data: {
      name: "Vrindavan",
      localities: "Vrindavan\nGovardhan\nGokul",
      pincodes: "281121,281121",
      charge: 50,
      freeAbove: 1000,
      minOrder: 0,
      estimatedHours: 4,
      isActive: true,
      displayOrder: 2,
    },
  });
  console.log("  ✓ Vrindavan — ₹50, free above ₹1000, 4 hour ETA");

  // ── 3. Recreate payment methods (from original seed) ──
  console.log("\nCreating payment methods (original seed data)...");

  // COD — always active by default; customers pay cash on delivery.
  await prisma.paymentMethod.create({
    data: {
      key: "cod",
      label: "Cash on Delivery",
      description: "Pay with cash when your order is delivered",
      icon: "Banknote",
      displayOrder: 1,
      isActive: true,
    },
  });
  console.log("  ✓ Cash on Delivery — active");

  // QR Code — active by default. Admin uploads a QR image via Payment Methods view.
  await prisma.paymentMethod.create({
    data: {
      key: "qr",
      label: "QR Code Payment",
      description: "Scan our QR code and pay when your order is delivered",
      icon: "QrCode",
      displayOrder: 2,
      isActive: true,
      config: JSON.stringify({ qrImage: "" }),
    },
  });
  console.log("  ✓ QR Code Payment — active (no QR image uploaded yet)");

  // Razorpay — disabled by default; admin must enter Key ID + Key Secret.
  await prisma.paymentMethod.create({
    data: {
      key: "razorpay",
      label: "Razorpay",
      description: "Pay securely online via UPI / cards / net banking (Razorpay)",
      icon: "CreditCard",
      gateway: "razorpay",
      displayOrder: 3,
      isActive: false,
      config: JSON.stringify({ keyId: "", keySecret: "" }),
    },
  });
  console.log("  ✓ Razorpay — inactive (admin must configure keys)");

  // UPI — kept for backward compat; disabled by default (admin can enable).
  await prisma.paymentMethod.create({
    data: {
      key: "upi",
      label: "UPI Payment",
      description: "Pay via UPI (Google Pay, PhonePe, Paytm)",
      icon: "Smartphone",
      displayOrder: 4,
      isActive: false,
    },
  });
  console.log("  ✓ UPI Payment — inactive (admin can enable)");

  // ── 4. Verify ──
  console.log("\n📊 Verification:");
  const pms = await prisma.paymentMethod.findMany({ orderBy: { displayOrder: 'asc' } });
  console.log(`\nPayment Methods (${pms.length}):`);
  pms.forEach(pm => {
    const active = pm.isActive ? "✅ active" : "❌ inactive";
    const config = pm.config ? ` [config: ${pm.config.substring(0, 40)}...]` : "";
    console.log(`  ${pm.displayOrder}. ${pm.key} → ${pm.label} ${active}${config}`);
    if (pm.description) console.log(`     "${pm.description}"`);
    if (pm.icon) console.log(`     icon: ${pm.icon}${pm.gateway ? `, gateway: ${pm.gateway}` : ""}`);
  });

  const dzs = await prisma.deliveryZone.findMany({ orderBy: { displayOrder: 'asc' } });
  console.log(`\nDelivery Zones (${dzs.length}):`);
  dzs.forEach(dz => {
    console.log(`  ${dz.displayOrder}. ${dz.name}`);
    console.log(`     charge: ₹${dz.charge}, free above: ₹${dz.freeAbove}, ETA: ${dz.estimatedHours}h`);
    console.log(`     pincodes: ${dz.pincodes}`);
    console.log(`     localities: ${dz.localities}`);
  });

  console.log("\n✅ Restore complete!");
  await prisma.$disconnect();
}

restore().catch((e) => {
  console.error("❌ Restore failed:", e.message);
  prisma.$disconnect();
  process.exit(1);
});
