// lib/usePetForm.ts
// Мэдэгдэх (PetForm) wizards-ийн логик custom hook-ууд — UI-ээс салгагдсан:
//   usePhotoUpload — зураг шахалт + content moderation
//   usePetLocation — geolocation + дүүрэг таамаглал
//   usePetSubmit   — submit pipeline (createPetReport + reset)
'use client';
import { reportError } from './errorTracking';
import { listingPhone } from './listingContact';
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { compressImage } from './imageCompress';
import { checkImageContent } from './contentModeration';
import { suggestDistrict } from './districtCoords';
import { createPetReport, findSimilarOwnReport } from './petService';
import { useToast } from '../components/Toast';
import { useLanguage } from './i18n';
import type { District } from './districts';
import type { PetStatus, PetType } from './types';
import { getErrorMessage } from './utils';
import { cleanText, isInputValidationError, optionalInteger } from './inputValidation';
import { fingerprintSubmission, resolveIdempotencyAttempt, type IdempotencyAttempt } from './idempotency';

// Дотоод утга (DB-д хадгалагдах) үргэлж Монгол хэвээр — зөвхөн харагдац орчуулагдана
export const TYPE_VALUES: PetType[] = ['Нохой', 'Муур', 'Бусад'];

export interface PetFormData {
  name: string;
  type: PetType;
  breed: string;
  color: string;
  place: string;
  district: District | '';
  phone: string;
  phoneHidden?: boolean;
  /** "Шагналтай" гэж тэмдэглэх эсэх */
  hasReward: boolean;
  /** Шагналын дүн (raw текст инпут) — НУУЦ, хоосон бол null-ээр хадгална */
  reward: string;
}

// ---------- Зураг: шахалт + content moderation ----------
export const MAX_REPORT_PHOTOS = 4;

export function usePhotoUpload() {
  const showToast = useToast();
  const { t } = useLanguage();
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [compressStatus, setCompressStatus] = useState('');

  const urls = useRef<string[]>([]);
  const generation = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; generation.current += 1; urls.current.forEach(url => URL.revokeObjectURL(url)); };
  }, []);

  function replacePhotos(files: File[]) {
    urls.current.forEach(url => URL.revokeObjectURL(url));
    urls.current = files.map(file => URL.createObjectURL(file));
    setPhotoFiles(files);
    setPreviews(urls.current);
  }

  function restore(files: File[]) {
    generation.current += 1;
    replacePhotos(files);
    setCompressing(false);
    setCompressStatus('');
  }

  async function importSavedPhoto(load: () => Promise<File>) {
    if (urls.current.length) return;
    const currentGeneration = ++generation.current;
    setCompressing(true);
    setCompressStatus(t('photo_optimizing'));
    try {
      const file = await load();
      if (mounted.current && currentGeneration === generation.current) replacePhotos([file]);
    } catch (error) {
      if (mounted.current && currentGeneration === generation.current) throw error;
    } finally {
      if (mounted.current && currentGeneration === generation.current) { setCompressing(false); setCompressStatus(''); }
    }
  }

  async function handlePhoto(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    const selected = picked.slice(0, Math.max(0, MAX_REPORT_PHOTOS - photoFiles.length));
    if (picked.length > selected.length) showToast(t('form_photo_limit'), 'info');
    if (!selected.length) return;
    const currentGeneration = ++generation.current;
    setCompressing(true);
    try {
      const accepted: File[] = [];
      for (let index = 0; index < selected.length; index += 1) {
        setCompressStatus(`${index + 1}/${selected.length} ${t('photo_optimizing')}`);
        const compressed = await compressImage(selected[index]);
        if (!mounted.current || currentGeneration !== generation.current) return;
        const check = await checkImageContent(compressed, message => {
          if (mounted.current && currentGeneration === generation.current) setCompressStatus(message);
        });
        if (!mounted.current || currentGeneration !== generation.current) return;
        if (!check.ok) {
          showToast(`${index + 1}-р зураг: ${check.reason}`, 'error');
          continue;
        }
        if (check.warning) showToast(`${index + 1}-р зураг: ${check.warning}`, 'info');
        accepted.push(compressed);
      }
      if (accepted.length) {
        const added = accepted.map(file => URL.createObjectURL(file));
        urls.current = [...urls.current, ...added];
        setPhotoFiles(current => [...current, ...accepted]);
        setPreviews(urls.current);
        showToast(`${accepted.length} ${t('photo_ready')}`, 'success');
      }
    } catch {
      if (mounted.current && currentGeneration === generation.current) showToast(t('form_photo_failed'), 'error');
    } finally {
      if (mounted.current && currentGeneration === generation.current) { setCompressing(false); setCompressStatus(''); }
    }
  }

  function openFilePicker() {
    if (!compressing) document.getElementById('photo-input')?.click();
  }

  function reset() { restore([]); }

  function removePhoto(index: number) {
    URL.revokeObjectURL(previews[index]);
    urls.current = urls.current.filter((_, itemIndex) => itemIndex !== index);
    setPhotoFiles((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setPreviews((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  return { photoFiles, previews, photoFile: photoFiles[0] ?? null, preview: previews[0] ?? null, compressing, compressStatus, handlePhoto, openFilePicker, removePhoto, importSavedPhoto, restore, reset };
}

// ---------- Байршил: geolocation + ойролцоо дүүрэг ----------
export function usePetLocation(onDistrictGuess?: (district: District | null) => void) {
  const showToast = useToast();
  const { t } = useLanguage();
  type Point = { lat: number; lng: number };
  const [coords, updateCoords] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const districtGuess = coords && suggestDistrict(coords.lat, coords.lng);

  useEffect(() => () => {
    request.current++;
    clearTimeout(timer.current);
  }, []);

  function cancelLocation() {
    request.current++;
    clearTimeout(timer.current);
    setLocating(false);
  }

  function setCoords(point: Point | null) {
    cancelLocation();
    updateCoords(point);
  }

  function pickPoint(point: Point) {
    setCoords(point);
    onDistrictGuess?.(suggestDistrict(point.lat, point.lng));
  }

  function handleUseLocation() {
    if (!navigator.geolocation) {
      showToast(t('location_not_supported'), 'error');
      return;
    }
    const token = ++request.current;
    const timeout = 10000;
    setLocating(true);
    function fail(denied = false) {
      if (token !== request.current) return;
      cancelLocation();
      showToast(denied ? t('form_location_denied') : t('location_failed'), 'error');
    }
    // Some browsers wait for permission before starting the native timeout.
    clearTimeout(timer.current);
    timer.current = setTimeout(() => fail(), timeout);
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (token !== request.current) return;
          const { latitude, longitude } = pos.coords;
          pickPoint({ lat: latitude, lng: longitude });
          showToast(t('location_point_set'), 'success');
        },
        error => fail(error.code === 1),
        { timeout },
      );
    } catch {
      fail();
    }
  }

  function reset() {
    setCoords(null);
  }

  return { coords, locating, handleUseLocation, setCoords, pickPoint, cancelLocation, districtGuess, reset };
}

// ---------- Submit: createPetReport + төлөв ----------
export function usePetSubmit({
  userId, status, form, checking, photoFiles, coords, onSuccess, onAttempt,
}: {
  userId: string;
  checking: boolean;
  status: PetStatus;
  form: PetFormData;
  photoFiles: File[];
  coords: { lat: number; lng: number } | null;
  onSuccess: (id: string) => void | Promise<void>;
  onAttempt?: (attempt: IdempotencyAttempt) => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [done, setDone] = useState(false);
  const [newPetId, setNewPetId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attemptRef = useRef<IdempotencyAttempt | null>(null);
  const inFlight = useRef(false);
  const [similar, setSimilar] = useState<{ id: string; fingerprint: string } | null>(null);
  const fingerprint = fingerprintSubmission({ status, form, coords }, photoFiles);
  const similarId = similar?.fingerprint === fingerprint ? similar.id : null;
  const lookup = useRef<{ started: number; result: Promise<string | null> } | null>(null);
  const { district, type, color, place } = form;

  // Start the bounded, owner-only lookup while the contact choice is being filled.
  useEffect(() => {
    if (!checking || !district || attemptRef.current) return;
    lookup.current = {
      started: Date.now(),
      result: findSimilarOwnReport(userId, { status, district, type, color, place }),
    };
    return () => { lookup.current = null; };
  }, [checking, userId, status, district, type, color, place]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inFlight.current || done) return;
    if (!form.district) {
      setError(t('form_district_required'));
      return;
    }
    if (navigator.onLine === false) return;
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    let publishing = false;
    try {
      const retry = attemptRef.current?.fingerprint === fingerprint;
      if (!similarId && !retry) {
        setStatusMsg(t('form_checking_reports'));
        const pending = lookup.current;
        const id = await (pending && Date.now() - pending.started < 15000
          ? pending.result
          : findSimilarOwnReport(userId, { status, district: form.district, type, color, place }));
        if (id) {
          setSimilar({ id, fingerprint });
          return;
        }
      }
      setSimilar(null);
      setStatusMsg(t('submitting'));
      const attempt = resolveIdempotencyAttempt(attemptRef.current, fingerprint);
      attemptRef.current = attempt;
      await onAttempt?.(attempt);
      const id = await createPetReport(
        {
          ...form,
          district: form.district,
          name: cleanText(form.name, 100, 'Нэр'),
          breed: cleanText(form.breed, 100, 'Үүлдэр'),
          color: cleanText(form.color, 100, 'Онцгой шинж тэмдэг', true),
          place: cleanText(form.place, 300, 'Байршил', true),
          phone: listingPhone(form.phone, form.phoneHidden),
          status,
          hasReward: form.hasReward,
          reward: form.hasReward ? optionalInteger(form.reward, { min: 0, max: 100_000_000, label: 'Шагналын дүн' }) : null,
          photoFile: photoFiles[0] ?? null,
          photoFiles,
          lat: coords?.lat,
          lng: coords?.lng,
        },
        (count, total) => {
          publishing = count === total;
          setStatusMsg(publishing ? t('form_confirming') : `${t('form_uploading')} ${count}/${total}`);
        },
        attempt.key,
        { retry },
      );
      attemptRef.current = null;
      await onSuccess(id);
      setNewPetId(id);
      setDone(true);
    } catch (err) {
      reportError(err, { area: 'frontend', operation: 'create-pet-report' });
      const msg = getErrorMessage(err);
      setError(isInputValidationError(err) || (msg && msg.includes('олон удаа'))
        ? msg
        : publishing ? t('form_unconfirmed') : t('form_generic_error'));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
      setStatusMsg('');
    }
  }

  function reset() {
    setSubmitting(false);
    setStatusMsg('');
    setDone(false);
    setSimilar(null);
    setNewPetId(null);
    setError(null);
    attemptRef.current = null;
  }

  return { submitting, similarId, statusMsg, done, newPetId, error, handleSubmit, reset, restoreAttempt: (value: IdempotencyAttempt | null) => { attemptRef.current = value; } };
}
