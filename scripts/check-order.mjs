import { PrismaClient } from '@prisma/client';
const source = new PrismaClient({
  datasources: { db: { url: "postgresql://postgres.zdorfwdodujapdqklcnz:Divyam@745302PMS@aws-1-ap-south-1.pooler.supabase.com:5432/postgres" } },
});
const orders = await source.order.findMany();
console.log('Orders:', orders.length);
for (const o of orders) {
  console.log('  Order:', o.id, 'customer:', o.customerId, 'status:', o.status);
  console.log('  paymentStatus:', o.paymentStatus, 'paymentMethod:', o.paymentMethod);
}
const cartItems = await source.cartItem.findMany({ include: { product: { select: { id: true, name: true, status: true } } } });
console.log('\nCart items:', cartItems.length);
for (const c of cartItems) {
  console.log('  Cart:', c.id, 'product:', c.productId, 'product status:', c.product?.status || 'NOT FOUND');
}
await source.$disconnect();
process.exit(0);
