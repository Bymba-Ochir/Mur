/** Building, yard, entrance or door numbers that would point at someone's home on a public listing. */
const HOME_NUMBER = [
  /\d\s*(?:-?\s*(?:р|дугаар|дүгээр)\s*)?(?:тоот|хашаа|байр(?!ш)|байшин|орц)/iu,
  /(?<!\p{L})(?:тоот|хашаа|байр|байшин|орц)(?:н?ы|гийн|ийн)?\s*(?:дугаар\s*)?[№#:]?\s*\d/iu,
  /(?<!\p{L})(?:apt|apartment|unit|house|flat|building|bldg|door)\.?\s*(?:no\.?|number|#)?\s*\d/iu,
  // «9-р гудамж 234»: the street has its own number, so the one after it is the yard.
  /(?<=\d\s*-?\s*(?:р\s*)?гудамж(?:ны)?[\s,]*)[№#]?\s*\d+(?![\d-]|\s*(?:р|дугаар|дүгээр)(?!\p{L}))/iu,
];
const KHOROO = /\d+\s*(?:-?\s*(?:р|дугаар|дүгээр)\s*)?хороо(?!л)|(?<!\p{L})khoroo\s*(?:no\.?|#)?\s*\d+|\d+(?:st|nd|rd|th)?\s+khoroo(?!\p{L})/iu;

export function hasHomeNumber(place: string): boolean {
  return HOME_NUMBER.some((pattern) => pattern.test(place));
}

/**
 * The part of a place that may be public. With a home number in it only the khoroo stays; without a khoroo,
 * each comma-separated part ends where the number starts. The result can be empty: then only the district is known.
 */
export function publicPlace(place: string): string {
  if (!hasHomeNumber(place)) return place;
  const khoroo = KHOROO.exec(place);
  if (khoroo) return khoroo[0].trim();
  const kept = place.split(/[,;\n]/).map((part) => {
    const starts = HOME_NUMBER.map((pattern) => pattern.exec(part)?.index ?? part.length);
    const start = Math.min(...starts);
    return (start < part.length ? part.slice(0, start).replace(/[\d\s/\\.№#-]+$/u, '') : part).trim();
  }).filter(Boolean).join(', ');
  return hasHomeNumber(kept) ? '' : kept;
}
