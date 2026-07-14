/* eslint-disable no-console */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  const adminPassword = await bcrypt.hash('Admin@123', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@rentfinder.com' },
    update: {},
    create: {
      email: 'admin@rentfinder.com',
      passwordHash: adminPassword,
      name: 'Platform Admin',
      role: 'ADMIN',
    },
  });
  console.log('Seeded admin:', admin.email, '(password: Admin@123)');

  const ownerPassword = await bcrypt.hash('Owner@123', 10);
  const owner = await prisma.user.upsert({
    where: { email: 'owner@example.com' },
    update: {},
    create: {
      email: 'owner@example.com',
      passwordHash: ownerPassword,
      name: 'Priya Owner',
      role: 'OWNER',
    },
  });
  console.log('Seeded owner:', owner.email, '(password: Owner@123)');

  const tenantPassword = await bcrypt.hash('Tenant@123', 10);
  const tenant = await prisma.user.upsert({
    where: { email: 'tenant@example.com' },
    update: {},
    create: {
      email: 'tenant@example.com',
      passwordHash: tenantPassword,
      name: 'Rahul Tenant',
      role: 'TENANT',
    },
  });
  console.log('Seeded tenant:', tenant.email, '(password: Tenant@123)');

  await prisma.tenantProfile.upsert({
    where: { userId: tenant.id },
    update: {},
    create: {
      userId: tenant.id,
      preferredLocation: 'Koramangala, Bangalore',
      budgetMin: 12000,
      budgetMax: 18000,
      moveInDate: new Date('2026-08-01'),
      notes: 'Working professional, non-smoker, prefers a quiet locality close to metro.',
    },
  });

  await prisma.listing.createMany({
    data: [
      {
        ownerId: owner.id,
        title: 'Sunny private room near Koramangala metro',
        location: 'Koramangala, Bangalore',
        rent: 15000,
        availableFrom: new Date('2026-08-05'),
        roomType: 'PRIVATE_ROOM',
        furnishing: 'FURNISHED',
        description: '2BHK shared flat, private room, 5 min walk to metro, WiFi included.',
        photos: JSON.stringify([]),
      },
      {
        ownerId: owner.id,
        title: 'Budget shared room in Indiranagar',
        location: 'Indiranagar, Bangalore',
        rent: 9000,
        availableFrom: new Date('2026-09-01'),
        roomType: 'SHARED_ROOM',
        furnishing: 'SEMI_FURNISHED',
        description: 'Shared room, ideal for students, close to Indiranagar market.',
        photos: JSON.stringify([]),
      },
      {
        ownerId: owner.id,
        title: 'Entire 1BHK in Whitefield',
        location: 'Whitefield, Bangalore',
        rent: 25000,
        availableFrom: new Date('2026-08-15'),
        roomType: 'ENTIRE_PLACE',
        furnishing: 'FURNISHED',
        description: 'Full independent 1BHK, gated community, gym & pool access.',
        photos: JSON.stringify([]),
      },
    ],
    skipDuplicates: true,
  });

  console.log('Seeded 3 demo listings.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
