/**
 * Fix CHECK constraint and migrate statuses
 * 
 * This script:
 * 1. Drops the old CHECK constraint on call_status
 * 2. Creates a new CHECK constraint with all valid statuses
 * 3. Migrates existing data to new status values
 */

import { prisma } from '../src/modules/config/prisma';
import { CampaignContactCallStatus } from '../src/types/enums';

async function fixConstraintAndMigrate() {
  console.log('Starting constraint fix and migration...');

  try {
    // Step 1: Drop the old CHECK constraint
    console.log('Step 1: Dropping old CHECK constraint...');
    await prisma.$executeRawUnsafe(`
      ALTER TABLE campaign_contacts 
      DROP CONSTRAINT IF EXISTS campaign_contacts_call_status_check;
    `);
    console.log('✓ Old constraint dropped');

    // Step 2: Create new CHECK constraint with all valid statuses
    console.log('Step 2: Creating new CHECK constraint...');
    await prisma.$executeRawUnsafe(`
      ALTER TABLE campaign_contacts 
      ADD CONSTRAINT campaign_contacts_call_status_check 
      CHECK (call_status IN (
        'added_in_queue',
        'in_progress',
        'finished',
        'voicemail',
        'failed',
        'unavailable',
        'pending',
        'completed'
      ));
    `);
    console.log('✓ New constraint created (includes old and new statuses)');

    // Step 3: Migrate statuses
    console.log('Step 3: Migrating statuses...');

    // Update pending -> added_in_queue
    const pendingUpdate = await prisma.campaignContact.updateMany({
      where: {
        call_status: 'pending',
      },
      data: {
        call_status: CampaignContactCallStatus.ADDED_IN_QUEUE,
      },
    });
    console.log(`✓ Updated ${pendingUpdate.count} contacts from 'pending' to 'added_in_queue'`);

    // Update completed -> finished
    const completedUpdate = await prisma.campaignContact.updateMany({
      where: {
        call_status: 'completed',
      },
      data: {
        call_status: CampaignContactCallStatus.FINISHED,
      },
    });
    console.log(`✓ Updated ${completedUpdate.count} contacts from 'completed' to 'finished'`);

    // Step 4: Update constraint to only allow new statuses (optional - for strict validation)
    console.log('Step 4: Updating constraint to only allow new statuses...');
    await prisma.$executeRawUnsafe(`
      ALTER TABLE campaign_contacts 
      DROP CONSTRAINT campaign_contacts_call_status_check;
    `);

    await prisma.$executeRawUnsafe(`
      ALTER TABLE campaign_contacts 
      ADD CONSTRAINT campaign_contacts_call_status_check 
      CHECK (call_status IN (
        'added_in_queue',
        'queued_in_dasha',
        'in_progress',
        'finished',
        'voicemail',
        'failed',
        'unavailable'
      ));
    `);
    console.log('✓ Constraint updated to only allow new statuses');

    console.log('\n✅ Constraint fix and migration completed successfully!');
  } catch (error: any) {
    console.error('❌ Error during migration:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run migration
fixConstraintAndMigrate();

