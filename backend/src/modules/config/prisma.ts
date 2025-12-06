import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from '../../config/env';

// PrismaClient is attached to the `global` object in development to prevent
// exhausting your database connection limit.
const globalForPrisma = global as unknown as { prisma: PrismaClient };

console.log('DB URL:', config.db.url.replace(/:[^:@]+@/, ':****@')); // Log masked URL

const adapter = new PrismaPg({ connectionString: config.db.url });

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    adapter,
    log: config.logging.level === 'debug' ? ['query', 'error', 'warn'] : ['error'],
  });

if (config.env !== 'production') globalForPrisma.prisma = prisma;

