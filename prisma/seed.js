/**
 * Database Seed Script for BuildConnect (SIH 2026)
 * Securely initializes development Administrator and standard Services catalog.
 */

const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const env = require('../src/config/env');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting BuildConnect database seeding...');

  // 1. Seed Development Administrator
  const adminEmail = env.ADMIN_EMAIL;
  const adminPassword = env.ADMIN_PASSWORD;
  const adminName = env.ADMIN_NAME;
  const adminPhone = env.ADMIN_PHONE;

  const saltRounds = env.BCRYPT_SALT_ROUNDS || 10;
  const passwordHash = await bcrypt.hash(adminPassword, saltRounds);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail.toLowerCase() },
    update: {
      name: adminName,
      phone: adminPhone,
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
    },
    create: {
      name: adminName,
      email: adminEmail.toLowerCase(),
      phone: adminPhone,
      passwordHash,
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
    },
  });

  console.log(`✅ Admin account seeded: ${adminUser.email} (Role: ${adminUser.role})`);

  // 2. Seed Default Core Services
  const defaultServices = [
    { name: 'Electrician', slug: 'electrician', category: 'Electrical', description: 'Home and commercial electrical repairs and installations' },
    { name: 'Plumber', slug: 'plumber', category: 'Plumbing', description: 'Pipe fittings, leak repairs, and sanitation services' },
    { name: 'Carpenter', slug: 'carpenter', category: 'Woodwork', description: 'Furniture making, repair, and woodwork fittings' },
    { name: 'Painter', slug: 'painter', category: 'Painting', description: 'Interior and exterior wall painting and surface finishing' },
    { name: 'AC Repair', slug: 'ac-repair', category: 'Appliances', description: 'Air conditioning servicing, gas refill, and repair' },
    { name: 'Cleaner', slug: 'cleaner', category: 'Housekeeping', description: 'Deep home and office cleaning and sanitization' },
    { name: 'Driver', slug: 'driver', category: 'Transportation', description: 'Personal, on-demand, and commercial vehicle driving' },
    { name: 'Gardener', slug: 'gardener', category: 'Landscaping', description: 'Lawn maintenance, tree pruning, and garden care' },
    { name: 'Tutor', slug: 'tutor', category: 'Education', description: 'Home and private tutoring for academics and vocational skills' },
  ];

  for (const service of defaultServices) {
    await prisma.service.upsert({
      where: { slug: service.slug },
      update: {
        name: service.name,
        category: service.category,
        description: service.description,
        isActive: true,
      },
      create: {
        name: service.name,
        slug: service.slug,
        category: service.category,
        description: service.description,
        isActive: true,
      },
    });
  }

  console.log(`✅ Seeded ${defaultServices.length} default service categories.`);
  console.log('🎉 Database seeding completed successfully.');
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
