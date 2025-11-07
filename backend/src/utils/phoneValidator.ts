/**
 * Phone number validator
 * Ported/adopted from blackbox-cli patterns
 * Validates E.164 format phone numbers
 */

/**
 * Validate phone number in E.164 format
 * Must start with + followed by country code and number
 * If number doesn't have +, it will be added
 */
export function validatePhoneNumber(phone: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  if (!phone) {
    return { valid: false, error: 'Phone number is required' };
  }

  // E.164 format: +[country code][number] (1-15 digits after +)
  const e164Regex = /^\+[1-9]\d{1,14}$/;

  // Convert to string and handle scientific notation
  let phoneStr = String(phone);

  // Convert scientific notation (e.g., "9.17002E+11" -> "917002000000")
  const scientificNotationRegex = /^(\d+\.?\d*)[eE]\+?(\d+)$/;
  const match = phoneStr.match(scientificNotationRegex);
  if (match) {
    const base = parseFloat(match[1]);
    const exponent = parseInt(match[2], 10);
    phoneStr = (base * Math.pow(10, exponent)).toFixed(0);
  }

  // Remove spaces, dashes, parentheses, and other non-digit characters except +
  // Also remove decimal points from numbers (e.g., "917002000000.0" -> "917002000000")
  let cleaned = phoneStr.replace(/[\s\-\(\)]/g, '');
  if (cleaned.includes('.') && !cleaned.startsWith('+')) {
    // If it's a number with decimal, remove the decimal part
    cleaned = cleaned.split('.')[0];
  }

  // Check if it already has + prefix
  if (cleaned.startsWith('+')) {
    // Already has +, keep it as is
    // Just validate the format
    if (!e164Regex.test(cleaned)) {
      return {
        valid: false,
        error: `Invalid phone format. Expected E.164 format (e.g., +15551234567), got: ${phone}`,
      };
    }
    return {
      valid: true,
      normalized: cleaned,
    };
  } else {
    // Doesn't have +, add it
    // If it starts with 00 (international format), replace with +
    if (cleaned.startsWith('00')) {
      cleaned = '+' + cleaned.substring(2);
    } else {
      // Add + prefix
      cleaned = '+' + cleaned;
    }

    // Validate format after adding +
    if (!e164Regex.test(cleaned)) {
      return {
        valid: false,
        error: `Invalid phone format. Expected E.164 format (e.g., +15551234567), got: ${phone}`,
      };
    }

    return {
      valid: true,
      normalized: cleaned,
    };
  }
}

/**
 * Normalize phone number to E.164 format
 * Adds + prefix if missing, keeps + if present
 */
export function normalizePhoneNumber(phone: string): string | null {
  if (!phone) {
    return null;
  }

  // Remove spaces, dashes, parentheses, and other non-digit characters except +
  let cleaned = phone.replace(/[\s\-\(\)\.]/g, '');

  // If it already has +, keep it as is
  if (cleaned.startsWith('+')) {
    return cleaned;
  }

  // If it doesn't have +, add it
  // If it starts with 00 (international format), replace with +
  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.substring(2);
  } else {
    // Add + prefix
    cleaned = '+' + cleaned;
  }

  return cleaned;
}

