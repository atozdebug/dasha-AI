/**
 * Data Migration Script
 * Updates existing records to use new status values
 * 
 * Run this AFTER running the Prisma migration
 * Usage: npx tsx scripts/migrate-statuses.ts
 */

import { prisma } from '../src/modules/config/prisma';
import { CampaignContactCallStatus } from '../src/types/enums';

async function migrateStatuses() {
  console.log('Starting status migration...');

  try {
    // Update contacts with old "pending" status to "added_in_queue"
    const pendingUpdate = await prisma.campaignContact.updateMany({
      where: {
        call_status: 'pending',
      },
      data: {
        call_status: CampaignContactCallStatus.ADDED_IN_QUEUE,
      },
    });
    console.log(`✓ Updated ${pendingUpdate.count} contacts from 'pending' to 'added_in_queue'`);

    // Update contacts with old "completed" status to "finished"
    const completedUpdate = await prisma.campaignContact.updateMany({
      where: {
        call_status: 'completed',
      },
      data: {
        call_status: CampaignContactCallStatus.FINISHED,
      },
    });
    console.log(`✓ Updated ${completedUpdate.count} contacts from 'completed' to 'finished'`);

    // Note: 'in_progress' and 'failed' remain the same, no update needed

    console.log('\n✅ Status migration completed successfully!');
  } catch (error: any) {
    console.error('❌ Error during migration:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run migration
migrateStatuses();

