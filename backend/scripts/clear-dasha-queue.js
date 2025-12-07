#!/usr/bin/env node

/**
 * Clear Dasha Queue Script
 * Removes all calls from Dasha's queue (for testing only)
 * 
 * Usage:
 *   node scripts/clear-dasha-queue.js
 * 
 * This script:
 * 1. Fetches all calls from Dasha queue
 * 2. Removes each call from the queue
 */

const axios = require('axios');
const path = require('path');
const fs = require('fs');

// Load .env file from backend directory
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  require('dotenv').config({ path: envPath });
} else {
  require('dotenv').config();
}

const DASHA_API_KEY = process.env.DASHA_API_KEY;
const DASHA_API_URL = 'https://blackbox.dasha.ai';

if (!DASHA_API_KEY) {
  console.error('❌ Error: DASHA_API_KEY environment variable is not set');
  console.error('Please set DASHA_API_KEY in your .env file');
  process.exit(1);
}

/**
 * Get all calls from the queue
 */
async function getQueueCalls(skip = 0, take = 1000) {
  try {
    const response = await axios.get(`${DASHA_API_URL}/api/v1/calls/queue/list`, {
      headers: {
        Authorization: `Bearer ${DASHA_API_KEY}`,
        'Content-Type': 'application/json',
      },
      params: {
        skip,
        take,
      },
    });

    return response.data;
  } catch (error) {
    if (error.response) {
      console.error(`❌ Error fetching queue: ${error.response.status} ${error.response.statusText}`);
      console.error('Response:', error.response.data);
    } else {
      console.error('❌ Error fetching queue:', error.message);
    }
    throw error;
  }
}

/**
 * Remove a call from the queue
 */
async function removeCallFromQueue(callId) {
  try {
    await axios.delete(`${DASHA_API_URL}/api/v1/calls/${callId}`, {
      headers: {
        Authorization: `Bearer ${DASHA_API_KEY}`,
        'Content-Type': 'application/json',
      },
    });
    return true;
  } catch (error) {
    if (error.response) {
      // 404 means call already removed or doesn't exist - that's okay
      if (error.response.status === 404) {
        return true; // Already removed
      }
      console.error(`❌ Error removing call ${callId}: ${error.response.status} ${error.response.statusText}`);
      console.error('Response:', error.response.data);
    } else {
      console.error(`❌ Error removing call ${callId}:`, error.message);
    }
    return false;
  }
}

/**
 * Clear all calls from the queue
 */
async function clearQueue() {
  console.log('🔄 Fetching calls from Dasha queue...\n');

  try {
    // Get all calls (with pagination if needed)
    let allCalls = [];
    let skip = 0;
    const take = 1000; // Max per request
    let hasMore = true;

    while (hasMore) {
      const queueData = await getQueueCalls(skip, take);
      const calls = queueData.calls || [];
      const total = queueData.total || 0;

      allCalls = allCalls.concat(calls);
      
      console.log(`📊 Found ${calls.length} calls in this batch (Total: ${allCalls.length}/${total})`);

      if (calls.length < take || allCalls.length >= total) {
        hasMore = false;
      } else {
        skip += take;
      }
    }

    if (allCalls.length === 0) {
      console.log('✅ Queue is already empty!');
      return;
    }

    console.log(`\n📋 Total calls in queue: ${allCalls.length}`);
    console.log('🗑️  Removing calls from queue...\n');

    let removed = 0;
    let failed = 0;

    // Remove each call
    for (let i = 0; i < allCalls.length; i++) {
      const call = allCalls[i];
      const progress = `[${i + 1}/${allCalls.length}]`;
      
      process.stdout.write(`${progress} Removing call ${call.callId}... `);
      
      const success = await removeCallFromQueue(call.callId);
      
      if (success) {
        removed++;
        console.log('✅');
      } else {
        failed++;
        console.log('❌');
      }

      // Small delay to avoid rate limiting
      if (i < allCalls.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }

    console.log('\n📊 Summary:');
    console.log(`   ✅ Removed: ${removed}`);
    if (failed > 0) {
      console.log(`   ❌ Failed: ${failed}`);
    }
    console.log(`   📋 Total: ${allCalls.length}`);
    console.log('\n✅ Queue clearing complete!');

  } catch (error) {
    console.error('\n❌ Fatal error:', error.message);
    process.exit(1);
  }
}

// Run the script
clearQueue()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

