import { describe, expect, it } from 'vitest';
import { hasHomeNumber, publicPlace } from '../../lib/placePrivacy';

describe('hasHomeNumber', () => {
  it.each([
    'Туршилтын гудамж 101 тоот', '7-р байр', '7 дугаар байрны урд', '3-р хороо, хашаа 25', 'Орц 2', '12-р орц, 45 тоот', 'ТООТ №8',
    '9-р гудамж 234', '9 гудамж, 12', '25-р байшин', 'Хашааны дугаар 25',
    'Sample street, apt 5', 'Building No. 12', 'house #7',
  ])('notices a home number in «%s»', (place) => expect(hasHomeNumber(place)).toBe(true));

  it.each([
    '', '3-р хороо, дэлгүүр', '100 айлын автобусны буудал', '2-р байршил', 'Хашаа ихтэй гудамж', 'Цэцэрлэгт хүрээлэн', '9-р гудамж', '9-р гудамж, 3-р хороо', 'Гудамж 9', '1-р эмнэлгийн хажууд',
    'Khoroo 3, near the shop', 'Greenhouse 5', 'Warehouse district',
  ])('leaves «%s» alone', (place) => expect(hasHomeNumber(place)).toBe(false));
});

describe('publicPlace', () => {
  it.each([
    ['3-р хороо, дэлгүүр', '3-р хороо, дэлгүүр'],
    ['15-р хороо туршилт 9-р гудамж 234 тоот', '15-р хороо'],
    ['7-р байрны урд, 3 дугаар хороо', '3 дугаар хороо'],
    ['3 хороо 12/45 тоот', '3 хороо'],
    ['Khoroo 3, building 12', 'Khoroo 3'],
    ['Туршилтын гудамж 101 тоот', 'Туршилтын гудамж'],
    ['Туршилтын гудамж 12/45 тоот', 'Туршилтын гудамж'],
    ['9-р гудамж 234', '9-р гудамж'],
    ['Хашаа 25, 9-р гудамж', '9-р гудамж'],
    ['100 айл, 7-р байр', '100 айл'],
    ['3-р хороолол, 7-р байр', '3-р хороолол'],
    ['Sample street, apt 5', 'Sample street'],
    ['7-р байр', ''], ['ТООТ №8', ''], ['', ''],
  ])('shows «%s» as «%s»', (place, shown) => {
    expect(publicPlace(place)).toBe(shown);
    expect(hasHomeNumber(publicPlace(place))).toBe(false);
    expect(publicPlace(publicPlace(place))).toBe(shown);
  });
});
