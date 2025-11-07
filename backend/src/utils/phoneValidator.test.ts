/**
 * Test cases for phone validator
 * Run with: npx ts-node src/modules/blackbox/phoneValidator.test.ts
 */

import { validatePhoneNumber, normalizePhoneNumber } from './phoneValidator';

function testPhoneValidator() {
  console.log('Testing phone number validator...\n');

  const testCases = [
    // Numbers with + (should be kept as is)
    { input: '+15551234567', expected: '+15551234567', description: 'Number with + prefix' },
    { input: '+1 555 123 4567', expected: '+15551234567', description: 'Number with + and spaces' },
    { input: '+1-555-123-4567', expected: '+15551234567', description: 'Number with + and dashes' },
    
    // Numbers without + (should have + added)
    { input: '15551234567', expected: '+15551234567', description: 'Number without + prefix' },
    { input: '1 555 123 4567', expected: '+15551234567', description: 'Number without +, with spaces' },
    { input: '1-555-123-4567', expected: '+15551234567', description: 'Number without +, with dashes' },
    
    // International format (00)
    { input: '0015551234567', expected: '+15551234567', description: 'Number with 00 prefix' },
    { input: '+0015551234567', expected: '+0015551234567', description: 'Number with +00 (kept as is)' },
  ];

  let passed = 0;
  let failed = 0;

  testCases.forEach(({ input, expected, description }) => {
    const result = validatePhoneNumber(input);
    const normalized = normalizePhoneNumber(input);
    
    if (result.valid && result.normalized === expected) {
      console.log(`✅ PASS: ${description}`);
      console.log(`   Input: "${input}" -> Output: "${result.normalized}"`);
      passed++;
    } else {
      console.log(`❌ FAIL: ${description}`);
      console.log(`   Input: "${input}"`);
      console.log(`   Expected: "${expected}"`);
      console.log(`   Got: "${result.normalized || 'invalid'}"`);
      console.log(`   Error: ${result.error || 'none'}`);
      failed++;
    }
    console.log('');
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
}

// Test the + prefix logic specifically
function testPlusPrefixLogic() {
  console.log('\n=== Testing + prefix logic ===\n');

  const plusTests = [
    { input: '+15551234567', shouldHavePlus: true },
    { input: '15551234567', shouldHavePlus: false },
    { input: '+1 555 123 4567', shouldHavePlus: true },
    { input: '1 555 123 4567', shouldHavePlus: false },
  ];

  plusTests.forEach(({ input, shouldHavePlus }) => {
    const hasPlus = input.startsWith('+');
    const normalized = normalizePhoneNumber(input);
    const hasPlusAfter = normalized?.startsWith('+') || false;

    console.log(`Input: "${input}"`);
    console.log(`  Has + before: ${hasPlus}`);
    console.log(`  Should add +: ${!shouldHavePlus}`);
    console.log(`  Normalized: "${normalized}"`);
    console.log(`  Has + after: ${hasPlusAfter}`);
    
    if (shouldHavePlus && hasPlusAfter) {
      console.log(`  ✅ Correct: Kept + as is\n`);
    } else if (!shouldHavePlus && hasPlusAfter) {
      console.log(`  ✅ Correct: Added + prefix\n`);
    } else {
      console.log(`  ❌ Incorrect\n`);
    }
  });
}

if (require.main === module) {
  testPhoneValidator();
  testPlusPrefixLogic();
}

export { testPhoneValidator, testPlusPrefixLogic };

