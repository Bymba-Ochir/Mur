/** Shown while a person has not written a name. */
export const NEUTRAL_NAME = 'МӨР хэрэглэгч';

/** Older accounts were named after their email address, which nobody chose. */
export function hasChosenName(displayName: string, email?: string | null): boolean {
  const name = displayName.trim();
  return Boolean(name) && name !== NEUTRAL_NAME && name.toLowerCase() !== email?.split('@')[0].toLowerCase();
}

/** One part of a public name: a letter first, and no email address or phone number. */
export function isPublicNamePart(value: string): boolean {
  return /^\p{L}[\p{L}\p{M}.\-'’ ]*$/u.test(value.trim());
}

/** The profile keeps one public name, written as "surname given". */
export function joinName(surname: string, given: string): string {
  return `${surname} ${given}`.trim().replace(/\s+/g, ' ');
}

/** For editing. A single word is a given name, and a name nobody chose starts empty. */
export function splitName(displayName: string, email?: string | null): { surname: string; given: string } {
  if (!hasChosenName(displayName, email)) return { surname: '', given: '' };
  const [first, ...rest] = displayName.trim().split(/\s+/);
  return rest.length ? { surname: first, given: rest.join(' ') } : { surname: '', given: first };
}
