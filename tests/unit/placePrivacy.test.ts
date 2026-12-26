import { describe, expect, it } from 'vitest';
import { hasHomeNumber } from '../../lib/placePrivacy';

describe('hasHomeNumber', () => {
  it.each([
    'Туршилтын гудамж 101 тоот', '7-р байр', '7 дугаар байрны урд', '3-р хороо, хашаа 25', 'Орц 2', '12-р орц, 45 тоот', 'ТООТ №8',
    'Sample street, apt 5', 'Building No. 12', 'house #7',
  ])('notices a home number in «%s»', (place) => expect(hasHomeNumber(place)).toBe(true));

  it.each([
    '', '3-р хороо, дэлгүүр', '100 айлын автобусны буудал', '2-р байршил', 'Хашаа ихтэй гудамж', 'Цэцэрлэгт хүрээлэн', '1-р эмнэлгийн хажууд',
    'Khoroo 3, near the shop', 'Greenhouse 5', 'Warehouse district',
  ])('leaves «%s» alone', (place) => expect(hasHomeNumber(place)).toBe(false));
});
