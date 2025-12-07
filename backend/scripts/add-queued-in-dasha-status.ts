/**
 * Add queued_in_dasha status to database constraint
 * 
 * This script updates the CHECK constraint to include the new 'queued_in_dasha' status
 */

import { prisma } from '../src/modules/config/prisma';

async function addQueuedInDashaStatus() {
  console.log('Adding queued_in_dasha status to constraint...');

  try {
    // Step 1: Drop the existing CHECK constraint
    console.log('Step 1: Dropping existing CHECK constraint...');
    await prisma.$executeRawUnsafe(`
      ALTER TABLE campaign_contacts 
      DROP CONSTRAINT IF EXISTS campaign_contacts_call_status_check;
    `);
    console.log('✓ Constraint dropped');

    // Step 2: Create new CHECK constraint with all valid statuses including queued_in_dasha
    console.log('Step 2: Creating new CHECK constraint with all statuses...');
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
    console.log('✓ New constraint created with queued_in_dasha status');

    console.log('\n✅ Constraint update completed successfully!');
  } catch (error: any) {
    console.error('❌ Error during update:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
addQueuedInDashaStatus();

