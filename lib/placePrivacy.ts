/** Building, yard, entrance or door numbers that would point at someone's home on a public listing. */
const HOME_NUMBER = [
  /\d\s*(?:-?\s*(?:р|дугаар)\s*)?(?:тоот|хашаа|байр(?!ш)|орц)/iu,
  /(?<!\p{L})(?:тоот|хашаа|байр|орц)\s*[№#]?\s*\d/iu,
  /(?<!\p{L})(?:apt|apartment|unit|house|flat|building|bldg|door)\.?\s*(?:no\.?|number|#)?\s*\d/iu,
];

export function hasHomeNumber(place: string): boolean {
  return HOME_NUMBER.some((pattern) => pattern.test(place));
}
