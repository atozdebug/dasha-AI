/**
 * Date formatting utilities
 * All dates are stored and handled in UTC
 */

/**
 * Format date to readable string (local timezone for display)
 * @param dateString - ISO date string or SQLite datetime string
 * @returns Formatted date string in local timezone
 */
export function formatDate(dateString: string | null | undefined): string {
    if (!dateString) return '-';

    // SQLite timestamps are in UTC but may not have timezone info
    // If it doesn't have 'Z' or timezone, assume it's UTC and append 'Z'
    let utcString = dateString;
    if (!dateString.includes('Z') && !dateString.includes('+') && !dateString.includes('-', 10)) {
        // If no timezone info, assume UTC
        utcString = dateString.endsWith('UTC') ? dateString : dateString + 'Z';
    }

    const date = new Date(utcString);
    // Check if date is valid
    if (isNaN(date.getTime())) return dateString;

    // Format in local timezone for display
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

/**
 * Format date to ISO string (UTC)
 * @param dateString - ISO date string or SQLite datetime string
 * @returns ISO date string in UTC
 */
export function formatDateISO(dateString: string | null | undefined): string {
    if (!dateString) return '';

    let utcString = dateString;
    if (!dateString.includes('Z') && !dateString.includes('+') && !dateString.includes('-', 10)) {
        utcString = dateString.endsWith('UTC') ? dateString : dateString + 'Z';
    }

    const date = new Date(utcString);
    if (isNaN(date.getTime())) return dateString;

    return date.toISOString();
}

/**
 * Get current date/time in UTC
 * @returns ISO date string in UTC
 */
export function getCurrentDateTime(): string {
    return new Date().toISOString();
}

