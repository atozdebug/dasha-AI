/**
 * Quick test for scientific notation handling
 */

import { validatePhoneNumber } from './phoneValidator';
import { parseCSV } from './csvProcessor';

async function testScientificNotation() {
  console.log('Testing scientific notation handling...\n');

  // Test case: "9.17002E+11" -> should convert to "917002000000"
  const testCases = [
    { input: '9.17002E+11', expected: '+917002000000', description: 'Scientific notation E+11' },
    { input: '9.17002e+11', expected: '+917002000000', description: 'Scientific notation e+11' },
    { input: '917002000000', expected: '+917002000000', description: 'Regular number' },
    { input: '+917002000000', expected: '+917002000000', description: 'Already has +' },
  ];

  console.log('Phone Validator Tests:');
  testCases.forEach(({ input, expected, description }) => {
    const result = validatePhoneNumber(input);
    const passed = result.valid && result.normalized === expected;
    console.log(`${passed ? '✅' : '❌'} ${description}: "${input}" -> "${result.normalized || 'invalid'}"`);
  });

  console.log('\n\nCSV Parser Tests:');
  const csvContent = `endpoint,name
9.17002E+11,Test User
917002000000,Test User 2
+917002000000,Test User 3`;

  try {
    const rows = await parseCSV(csvContent);
    console.log('Parsed rows:');
    rows.forEach((row, idx) => {
      console.log(`  Row ${idx + 1}: endpoint="${row.endpoint}"`);
    });
  } catch (error: any) {
    console.error('Error:', error.message);
  }
}

if (require.main === module) {
  testScientificNotation();
}

