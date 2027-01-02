export const FEEDBACK_CATEGORIES = ['suggestion', 'bug', 'other'] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_MIN_LENGTH = 10;
export const FEEDBACK_MAX_LENGTH = 2000;
export const FEEDBACK_PAGE_PATTERN = /^\/(?:[a-z0-9-]{1,48})?$/;

export function isFeedbackCategory(value: unknown): value is FeedbackCategory {
  return FEEDBACK_CATEGORIES.some((category) => category === value);
}

export function feedbackPage(pathname: string): string {
  const area = '/' + (pathname.split('/')[1] ?? '');
  return FEEDBACK_PAGE_PATTERN.test(area) ? area : '/';
}

export const FEEDBACK_CONTACT_MAX_LENGTH = 254;

/** An email address or an 8-digit Mongolian number. Empty means no answer is wanted; null means it cannot be used. */
export function feedbackContact(value: string): string | null {
  const text = value.trim();
  if (!text) return '';
  const digits = text.replace(/^\+?976/, '').replace(/[\s-]/g, '');
  if (/^\d{8}$/.test(digits)) return digits;
  return text.length <= FEEDBACK_CONTACT_MAX_LENGTH && /^[^\s@\p{Cc}]+@[^\s@\p{Cc}]+\.[^\s@\p{Cc}]{2,}$/u.test(text) ? text : null;
}
