import { describe, expect, it } from 'vitest';
import { clinicOpening, parseClinicHours } from '../../lib/clinicHours';
import { VET_CLINICS } from '../../lib/vetClinics';

/** 2026-12-21 was a Monday. Times are Ulaanbaatar time. */
const at = (day: number, time: string) => Math.floor(Date.parse(`2026-12-${21 + day}T${time}:00+08:00`) / 60_000);
const week = (text: string) => parseClinicHours(text)?.map((day) => day && `${day.opens / 60}-${day.closes / 60}`);

describe('clinic opening hours', () => {
  it('reads every schedule in the directory and leaves the rest unknown', () => {
    const unread = VET_CLINICS.filter((clinic) => !parseClinicHours(clinic.hoursEn)).map((clinic) => clinic.hoursEn);
    expect(new Set(unread)).toEqual(new Set(['Hours unconfirmed — please call before visiting', 'On call']));
  });
  it('gives the English and Mongolian texts the same times', () => {
    for (const clinic of VET_CLINICS) expect(clinic.hoursEn?.match(/\d\d:\d\d/g)).toEqual(clinic.hours.match(/\d\d:\d\d/g));
  });
  it('understands ranges, lists, groups and the remaining days', () => {
    expect(week('Mon, Wed–Fri 09:00–18:00, Sat–Sun 09:00–17:00, Tue closed')).toEqual(['9-18', null, '9-18', '9-18', '9-18', '9-17', '9-17']);
    expect(week('Tue, Sat 09:00–14:00, other days 09:00–18:30')).toEqual(['9-18.5', '9-14', '9-18.5', '9-18.5', '9-18.5', '9-14', '9-18.5']);
    expect(week('Weekdays 09:00–19:00, weekends 10:00–18:00')).toEqual(['9-19', '9-19', '9-19', '9-19', '9-19', '10-18', '10-18']);
    expect(week('Mon–Fri 09:00–17:00')).toEqual(['9-17', '9-17', '9-17', '9-17', '9-17', null, null]);
  });
  it.each(['', undefined, 'Fri–Mon 09:00–18:00', 'Mon 18:00–09:00', 'Mon–Fri 09:00–18:00, call on Sat', 'Mon 09:00–18:00, Mon 10:00–12:00', 'Sun closed'])('does not guess at %s', (text) => {
    expect(parseClinicHours(text)).toBeNull();
  });
  it('opens and closes on the minute', () => {
    const hours = 'Mon–Fri 09:00–18:00, Sat 10:00–16:00, Sun closed';
    expect(clinicOpening(hours, at(0, '08:59'))).toEqual({ state: 'closed', opens: '09:00', inDays: 0, day: 0 });
    expect(clinicOpening(hours, at(0, '09:00'))).toEqual({ state: 'open', closes: '18:00' });
    expect(clinicOpening(hours, at(0, '17:59'))).toEqual({ state: 'open', closes: '18:00' });
    expect(clinicOpening(hours, at(0, '18:00'))).toEqual({ state: 'closed', opens: '09:00', inDays: 1, day: 1 });
    expect(clinicOpening(hours, at(5, '20:00'))).toEqual({ state: 'closed', opens: '09:00', inDays: 2, day: 0 });
    expect(clinicOpening('Mon 09:00–10:00', at(0, '10:00'))).toEqual({ state: 'closed', opens: '09:00', inDays: 7, day: 0 });
    expect(clinicOpening('On call', at(0, '12:00'))).toBeNull();
  });
});
