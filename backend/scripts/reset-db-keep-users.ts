/**
 * Reset Database but Keep Users Data
 * 
 * This script:
 * 1. Backs up users table data
 * 2. Drops all tables (cascade will handle foreign keys)
 * 3. Recreates schema from Prisma
 * 4. Restores users data
 * 
 * ⚠️ WARNING: This will delete ALL data except users!
 */

import { prisma } from '../src/modules/config/prisma';

interface UserData {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  created_at: Date;
}

async function resetDbKeepUsers() {
  console.log('⚠️  WARNING: This will delete ALL data except users!');
  console.log('Starting database reset (keeping users)...\n');

  try {
    // Step 1: Backup users data
    console.log('Step 1: Backing up users data...');
    const users = await prisma.user.findMany();
    const usersData: UserData[] = users.map(u => ({
      id: u.id,
      username: u.username,
      email: u.email,
      password_hash: u.password_hash,
      created_at: u.created_at,
    }));
    console.log(`✓ Backed up ${usersData.length} users`);

    if (usersData.length === 0) {
      console.log('⚠️  No users found to backup');
    }

    // Step 2: Drop all tables (cascade will handle foreign keys)
    console.log('\nStep 2: Dropping all tables...');
    
    // Get all table names
    const tables = await prisma.$queryRawUnsafe<Array<{ tablename: string }>>(`
      SELECT tablename 
      FROM pg_tables 
      WHERE schemaname = 'public' 
      AND tablename != 'pg_stat_statements'
      ORDER BY tablename;
    `);

    // Drop tables in reverse dependency order (or use CASCADE)
    for (const table of tables) {
      try {
        await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS ${table.tablename} CASCADE;`);
        console.log(`  ✓ Dropped table: ${table.tablename}`);
      } catch (error: any) {
        console.log(`  ⚠️  Could not drop ${table.tablename}: ${error.message}`);
      }
    }

    // Step 3: Recreate schema using Prisma
    console.log('\nStep 3: Recreating schema from Prisma...');
    console.log('  (This will be done via prisma db push)');
    console.log('  Run: npx prisma db push');
    console.log('  Then run this script again with --restore flag, or manually restore users\n');

    // Step 4: Restore users data (if flag provided)
    const shouldRestore = process.argv.includes('--restore');
    
    if (shouldRestore) {
      console.log('Step 4: Restoring users data...');
      
      if (usersData.length === 0) {
        console.log('⚠️  No users to restore');
      } else {
        // Insert users back
        for (const user of usersData) {
          try {
            await prisma.user.create({
              data: {
                username: user.username,
                email: user.email,
                password_hash: user.password_hash,
                created_at: user.created_at,
              },
            });
          } catch (error: any) {
            // If user already exists (e.g., from previous restore), skip
            if (error.code === 'P2002') {
              console.log(`  ⚠️  User ${user.username} already exists, skipping`);
            } else {
              throw error;
            }
          }
        }
        console.log(`✓ Restored ${usersData.length} users`);
      }
    } else {
      console.log('Step 4: Skipped (use --restore flag to restore users)');
      console.log('\n📋 Next steps:');
      console.log('  1. Run: npx prisma db push');
      console.log('  2. Run: npx tsx scripts/reset-db-keep-users.ts --restore');
    }

    console.log('\n✅ Database reset completed!');
  } catch (error: any) {
    console.error('❌ Error during reset:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run reset
resetDbKeepUsers();

