import { PrismaClient } from "@prisma/client";
process.env.DATABASE_URL = "postgresql://neondb_owner:npg_EqesD1IbXiP0@ep-wispy-frog-azxkuo88-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?pgbouncer=true";
const db = new PrismaClient();
try {
  const count = await db.notificationTemplate.count();
  console.log("NotificationTemplate count:", count);
  const samples = await db.notificationTemplate.findMany({ take: 5, select: { key: true, name: true, channel: true } });
  console.log("Samples:", JSON.stringify(samples, null, 2));
} catch (e) {
  console.error("Error:", e.message);
} finally {
  await db.$disconnect();
}
