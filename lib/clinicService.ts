// lib/clinicService.ts
// Мал эмнэлгийн газрын байршил, хайх, ойролцоох функцууд
import { VET_CLINICS } from './vetClinics';
import { DISTRICTS } from './districts';
import { areaName } from './areaNames';
import { parseClinicHours } from './clinicHours';
import type { MappedVetClinic, VetClinic, VetService } from './types';

const CITY = 'Улаанбаатар';
/** A clinic with written hours is more use at the top; within each part the order stays. */
const LISTED_CLINICS = [...VET_CLINICS].sort((a, b) => Number(!parseClinicHours(a.hoursEn)) - Number(!parseClinicHours(b.hoursEn)));
const clinicDistricts = new Set(VET_CLINICS.map((clinic) => clinic.district));
clinicDistricts.delete(CITY);
export const CLINIC_AREAS = [CITY, ...[...clinicDistricts].sort((a, b) => a.localeCompare(b, 'mn'))];

export function isMappedClinic(clinic: VetClinic): clinic is MappedVetClinic {
  return clinic.location !== undefined;
}

export function clinicMapSearchUrl(clinic: VetClinic): string {
  const query = `${clinic.name}, ${clinic.address}, ${clinic.district}, Монгол`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * Haversine formulas — хоёр цэгийн хоорондын зай (км)
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export type ClinicWithDistance = MappedVetClinic & { distanceKm: number };

/**
 * Хамгийн ойр N эмнэлгийг haversine-аар эрэмбэлээд буцаана
 */
export function findNearestClinics(
  lat: number,
  lng: number,
  clinics: VetClinic[] = VET_CLINICS,
  limit = 5,
): ClinicWithDistance[] {
  return clinics
    .filter(isMappedClinic)
    .map((c) => ({ ...c, distanceKm: haversineKm(lat, lng, c.location.lat, c.location.lng) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

/**
 * Дүүрэг, үйлчилгээ, нэрээр шүүнэ
 */
export function searchClinics(opts: {
  district?: string;
  service?: VetService | '';
  query?: string;
}): VetClinic[] {
  let result = [...LISTED_CLINICS];

  if (opts.district) {
    result = result.filter((c) =>
      c.district === opts.district || (opts.district === CITY && DISTRICTS.some((district) => district === c.district)),
    );
  }
  if (opts.service) {
    const svc = opts.service as VetService;
    result = result.filter((c) => c.services.includes(svc));
  }
  if (opts.query && opts.query.trim()) {
    const q = opts.query.trim().toLowerCase();
    result = result.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        areaName(c.district, 'en').toLowerCase().includes(q) ||
        c.services.some((service) => service.toLowerCase().includes(q)) ||
        (c.phones || [c.phone]).some((phone) => phone.includes(q.replace(/[\s-]/g, ''))),
    );
  }

  return result;
}

/**
 * Зайг хүндрүүлэгч тэмдэглэгээ
 */
export function distanceLabel(km: number, lang: 'mn' | 'en' = 'mn'): string {
  if (km < 1) return `${Math.round(km * 1000)} ${lang === 'mn' ? 'м' : 'm'}`;
  return `${km.toFixed(1)} ${lang === 'mn' ? 'км' : 'km'}`;
}
