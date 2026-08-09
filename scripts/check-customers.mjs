import { PrismaClient } from "@prisma/client";
process.env.DATABASE_URL = "postgresql://neondb_owner:npg_EqesD1IbXiP0@ep-wispy-frog-azxkuo88-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?pgbouncer=true";
const db = new PrismaClient();
try {
  const total = await db.customer.count();
  const withPref = await db.appNotifPreference.count({ where: { enabled: true } });
  const withSubs = await db.pushSubscription.count({ where: { isActive: true } });
  const customers = await db.customer.findMany({ select: { id: true, name: true, email: true }, take: 10 });
  console.log("Total customers:", total);
  console.log("Customers with notif enabled:", withPref);
  console.log("Active push subscriptions:", withSubs);
  console.log("Sample customers:", JSON.stringify(customers, null, 2));
} catch (e) { console.error(e.message); }
finally { await db.$disconnect(); }
