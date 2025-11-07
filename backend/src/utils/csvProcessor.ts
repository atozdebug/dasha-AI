/**
 * CSV Processor
 * Ported/adopted from blackbox-cli patterns
 * Parses CSV files and validates data
 */

import * as Papa from 'papaparse';
import { validatePhoneNumber } from './phoneValidator';

export interface CSVRow {
  phone: string; // Required: phone number
  name?: string; // Optional: contact name
  [key: string]: any; // Additional metadata (any other columns)
}

export interface ProcessedRow extends CSVRow {
  endpoint: string; // Normalized phone number (for API calls)
  error_message?: string;
  valid: boolean;
}

/**
 * Convert scientific notation to regular number string
 * Handles cases like "9.17002E+11" -> "917002000000"
 */
function convertScientificNotation(value: any): string {
  if (typeof value === 'number') {
    // If it's already a number, convert to string without scientific notation
    return value.toFixed(0);
  }
  
  const str = String(value);
  
  // Check if it's in scientific notation (e.g., "9.17002E+11" or "9.17002e+11")
  const scientificNotationRegex = /^(\d+\.?\d*)[eE]\+?(\d+)$/;
  const match = str.match(scientificNotationRegex);
  
  if (match) {
    const base = parseFloat(match[1]);
    const exponent = parseInt(match[2], 10);
    const result = base * Math.pow(10, exponent);
    return result.toFixed(0);
  }
  
  return str;
}

/**
 * Normalize phone value to handle scientific notation and other formats
 */
function normalizePhone(value: any): string {
  if (!value) return '';
  
  // Convert scientific notation if present
  let normalized = convertScientificNotation(value);
  
  // Remove any decimal points if it's a number (handles "917002000000.0" -> "917002000000")
  if (normalized.includes('.') && !isNaN(parseFloat(normalized))) {
    normalized = normalized.split('.')[0];
  }
  
  return normalized;
}

/**
 * Parse CSV file buffer or string
 */
export async function parseCSV(csvData: string | Buffer): Promise<CSVRow[]> {
  return new Promise((resolve, reject) => {
    const csvString = typeof csvData === 'string' ? csvData : csvData.toString();

    Papa.parse(csvString, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header: string) => header.trim().toLowerCase(),
      transform: (value: any, field: string) => {
        // Keep phone as string to prevent scientific notation
        if (field === 'phone') {
          return normalizePhone(value);
        }
        return value;
      },
      complete: (results: Papa.ParseResult<CSVRow>) => {
        if (results.errors.length > 0) {
          const parseErrors = results.errors
            .map((e: Papa.ParseError) => `Row ${e.row}: ${e.message}`)
            .join('; ');
          reject(new Error(`CSV parsing errors: ${parseErrors}`));
          return;
        }
        
        // Post-process to ensure phone is properly formatted
        const processedData = results.data.map((row: any) => {
          if (row.phone) {
            row.phone = normalizePhone(row.phone);
          }
          return row;
        });
        
        resolve(processedData as CSVRow[]);
      },
      error: (error: Error) => {
        reject(new Error(`CSV parsing failed: ${error.message}`));
      },
    });
  });
}

/**
 * Validate and process CSV rows
 */
export function validateCSVRows(rows: CSVRow[]): ProcessedRow[] {
  return rows.map((row, index) => {
    const processed: ProcessedRow = {
      ...row,
      endpoint: '', // Will be set after validation
      valid: true,
    };

    // Validate phone (required field)
    if (!row.phone) {
      processed.valid = false;
      processed.error_message = 'Missing required field: phone';
      return processed;
    }

    const phoneValidation = validatePhoneNumber(row.phone);
    if (!phoneValidation.valid) {
      processed.valid = false;
      processed.error_message = phoneValidation.error || 'Invalid phone number';
      return processed;
    }

    // Set endpoint (normalized phone number) for API calls
    if (phoneValidation.normalized) {
      processed.endpoint = phoneValidation.normalized;
    } else {
      processed.endpoint = row.phone;
    }

    return processed;
  });
}

/**
 * Process CSV file: parse and validate
 */
export async function processCSV(csvData: string | Buffer): Promise<{
  valid: ProcessedRow[];
  invalid: ProcessedRow[];
  total: number;
}> {
  const rows = await parseCSV(csvData);
  const processed = validateCSVRows(rows);

  const valid = processed.filter((r) => r.valid);
  const invalid = processed.filter((r) => !r.valid);

  return {
    valid,
    invalid,
    total: processed.length,
  };
}

