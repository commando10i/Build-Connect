/**
 * Database Configuration
 * Initializes and manages Prisma Client lifecycle.
 */

const { PrismaClient } = require('@prisma/client');
const env = require('./env');

// Configure Prisma logging based on environment
const prismaOptions = {
  log: env.isDevelopment
    ? [
        { emit: 'event', level: 'query' },
        { emit: 'stdout', level: 'error' },
        { emit: 'stdout', level: 'info' },
        { emit: 'stdout', level: 'warn' },
      ]
    : [{ emit: 'stdout', level: 'error' }],
};

const prisma = new PrismaClient(prismaOptions);

// Optional development query logging
if (env.isDevelopment) {
  prisma.$on('query', (e) => {
    // Keep logs clean by filtering out noisy internal queries if needed
    // console.log(`[Prisma Query] ${e.query} - ${e.duration}ms`);
  });
}

/**
 * Connect to PostgreSQL database and verify connection
 */
const connectDB = async () => {
  try {
    await prisma.$connect();
    console.log('✅ PostgreSQL Database connected successfully via Prisma.');
    return true;
  } catch (error) {
    console.error('❌ Failed to connect to PostgreSQL database:', error.message);
    return false;
  }
};

/**
 * Disconnect Prisma client gracefully
 */
const disconnectDB = async () => {
  try {
    await prisma.$disconnect();
    console.log('🔌 Database disconnected gracefully.');
  } catch (error) {
    console.error('Error disconnecting database:', error.message);
  }
};

module.exports = {
  prisma,
  connectDB,
  disconnectDB,
};
