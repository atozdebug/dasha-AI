/**
 * Date formatting utilities for frontend
 * All dates are stored in UTC, displayed in local timezone
 */

/**
 * Format date to local timezone string
 * @param dateString - ISO date string or SQLite datetime string
 * @returns Formatted date string in local timezone
 */
export function formatDateSync(dateString: string | null | undefined): string {
  if (!dateString) return '-';
  
  // SQLite timestamps are in UTC but may not have timezone info
  let utcString = dateString;
  if (!dateString.includes('Z') && !dateString.includes('+') && !dateString.includes('-', 10)) {
    utcString = dateString.endsWith('UTC') ? dateString : dateString + 'Z';
  }
  
  const date = new Date(utcString);
  if (isNaN(date.getTime())) return dateString;
  
  // Format in local timezone (browser's timezone)
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

