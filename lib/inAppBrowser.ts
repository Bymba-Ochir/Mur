/** Browsers built into Facebook, Messenger and Instagram. Google may refuse to sign people in there. */
export function isInAppBrowser(userAgent: string): boolean {
  return /\bFBAN\/|\bFBAV\/|\bFB_IAB\/|\bInstagram\b/.test(userAgent);
}
