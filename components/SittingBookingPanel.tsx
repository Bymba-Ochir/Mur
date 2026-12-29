'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ulaanbaatarDate, bookingEstimate } from '../lib/bookingDate';
import { useAuth } from '../lib/useAuth';
import { useLanguage } from '../lib/i18n';
import { formatDate } from '../lib/dateTime';
import { createSittingBooking, createSittingReview, fetchSittingBookings, fetchSittingReviews, updateSittingBooking } from '../lib/workflowService';
import type { SittingBooking, SittingReview } from '../lib/workflowService';
import { getErrorMessage } from '../lib/utils';
import { useToast } from './Toast';
import Button from './ui/Button';
import Icon from './ui/icons';

type BookingPanelProps = { listingId: string; sitterId: string; dailyPrice: number | null };
export default function SittingBookingPanel(props: BookingPanelProps) {
  const { user } = useAuth();
  return <BookingPanel key={`${props.listingId}:${props.sitterId}:${user?.id ?? 'guest'}`} {...props} />;
}
function BookingPanel({ listingId, sitterId, dailyPrice }: BookingPanelProps) {
  const version = useRef(0);
  const mounted = useRef(true);
  const mutating = useRef(false);
  useEffect(() => { const counter = version; mounted.current = true; return () => { mounted.current = false; counter.current++; }; }, []);
  const { user } = useAuth(); const { t, lang } = useLanguage(); const showToast = useToast(); const owner = user?.id === sitterId;
  const [bookings, setBookings] = useState<SittingBooking[]>([]); const [reviews, setReviews] = useState<SittingReview[]>([]);
  const [start, setStart] = useState(''); const [end, setEnd] = useState(''); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState(5); const [comment, setComment] = useState(''); const [loading, setLoading] = useState(true); const [loadError, setLoadError] = useState('');
  const today = ulaanbaatarDate();
  const statusLabel = (status: SittingBooking['status']) => t(status === 'pending' ? 'request_pending' : status === 'accepted' ? 'request_accepted' : status === 'rejected' ? 'request_rejected' : status === 'completed' ? 'request_completed' : 'request_cancelled');

  const load = useCallback(async () => {
    if (!mounted.current) return;
    const request = ++version.current;
    setLoading(true); setLoadError('');
    try { const [reviewData, bookingData] = await Promise.all([fetchSittingReviews(sitterId), user ? fetchSittingBookings(listingId) : Promise.resolve([])]); if (mounted.current && request === version.current) { setReviews(reviewData); setBookings(bookingData); } }
    catch (error) { if (mounted.current && request === version.current) setLoadError(getErrorMessage(error, t('sitting_booking_load_error'))); } finally { if (mounted.current && request === version.current) setLoading(false); }
  }, [listingId, sitterId, t, user]);
  useEffect(() => { const counter = version; void Promise.resolve().then(load); return () => { counter.current++; }; }, [load]);

  const estimate = useMemo(() => bookingEstimate(dailyPrice, start, end), [dailyPrice, start, end]);
  async function submit() { if (mutating.current) return; mutating.current = true; setBusy(true); try { await createSittingBooking(listingId, start, end, note.trim()); if (!mounted.current) return; setStart(''); setEnd(''); setNote(''); showToast(t('sitting_booking_sent'), 'success'); await load(); } catch (error) { if (!mounted.current) return; showToast(getErrorMessage(error, t('form_generic_error')), 'error'); } finally { mutating.current = false; if (mounted.current) setBusy(false); } }
  async function decide(id: string, status: 'accepted' | 'rejected' | 'completed' | 'cancelled') { if (mutating.current) return; mutating.current = true; setBusy(true); try { await updateSittingBooking(id, status); if (!mounted.current) return; showToast(t('sitting_booking_updated'), 'success'); await load(); } catch (error) { if (!mounted.current) return; showToast(getErrorMessage(error, t('form_generic_error')), 'error'); } finally { mutating.current = false; if (mounted.current) setBusy(false); } }
  async function review(booking: SittingBooking) { if (mutating.current) return; mutating.current = true; setBusy(true); try { await createSittingReview(booking.id, sitterId, rating, comment.trim()); if (!mounted.current) return; setComment(''); showToast(t('sitting_review_saved'), 'success'); await load(); } catch (error) { if (!mounted.current) return; showToast(getErrorMessage(error, t('form_generic_error')), 'error'); } finally { mutating.current = false; if (mounted.current) setBusy(false); } }
  const reviewedIds = new Set(reviews.map((reviewItem) => reviewItem.bookingId)); const average = reviews.length ? reviews.reduce((sum, reviewItem) => sum + reviewItem.rating, 0) / reviews.length : null;

  return (
    <section className="booking-card" aria-labelledby="booking-title">
      <div className="section-heading"><div className="heading-icon"><Icon name="calendar" size={20} /></div><div><p>{t('sitting_eyebrow')}</p><h2 id="booking-title">{owner ? `${t('sitting_bookings_received')} (${bookings.length})` : t('sitting_booking_title')}</h2></div></div>
      {loadError ? <div className="inline-error" role="alert"><Icon name="alert" size={20} /><div><p>{t('sitting_booking_load_error')}</p><small>{loadError}</small></div><Button variant="secondary" onClick={() => void load()}>{t('err_retry')}</Button></div>
        : loading ? <div className="booking-skeleton" aria-busy="true"><span /><span /><span /></div> : (
          <>
            {!user && <p className="muted">{t('sitting_booking_login')}</p>}
            {user && !owner && <div className="booking-form"><label htmlFor="sit-start"><span>{t('sitting_booking_start')}</span><input id="sit-start" type="date" min={today} value={start} onChange={(event) => { setStart(event.target.value); if (end && end < event.target.value) setEnd(event.target.value); }} /></label><label htmlFor="sit-end"><span>{t('sitting_booking_end')}</span><input id="sit-end" type="date" min={start || today} value={end} onChange={(event) => setEnd(event.target.value)} /></label><label className="wide" htmlFor="sit-note"><span>{t('sitting_booking_note')}</span><textarea id="sit-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} placeholder={t('sitting_booking_note_placeholder')} rows={3} /></label>{estimate != null && <p className="estimate">{t('sitting_booking_estimate')}: ₮{estimate.toLocaleString(lang === 'mn' ? 'mn-MN' : 'en-US')}</p>}<div className="wide"><Button variant="secondary" onClick={submit} disabled={busy || !start || !end}>{t('sitting_booking_send')}</Button></div></div>}
            {bookings.length > 0 && <div className="booking-list">{bookings.map((booking) => <article key={booking.id}><div className="booking-row"><strong>{statusLabel(booking.status)}</strong><time>{booking.startDate} → {booking.endDate}</time></div>{booking.note && <p>{booking.note}</p>}{booking.totalPrice != null && <p className="total">{t('sitting_total')}: ₮{booking.totalPrice.toLocaleString(lang === 'mn' ? 'mn-MN' : 'en-US')}</p>}{owner && <Link href={`/users/${booking.customerId}`}>{t('sitting_booking_customer')}<span aria-hidden="true">→</span></Link>}<div className="actions">{owner && booking.status === 'pending' && <><Button variant="primary" onClick={() => void decide(booking.id, 'accepted')} disabled={busy}>{t('sitting_booking_accept')}</Button><Button variant="secondary" onClick={() => void decide(booking.id, 'rejected')} disabled={busy}>{t('sitting_booking_reject')}</Button></>}{owner && booking.status === 'accepted' && <Button variant="primary" onClick={() => void decide(booking.id, 'completed')} disabled={busy}>{t('sitting_booking_complete')}</Button>}{!owner && ['pending', 'accepted'].includes(booking.status) && <Button variant="secondary" onClick={() => void decide(booking.id, 'cancelled')} disabled={busy}>{t('sitting_booking_cancel')}</Button>}</div>{!owner && booking.status === 'completed' && !reviewedIds.has(booking.id) && <div className="review-form"><label htmlFor={`rating-${booking.id}`}><span>{t('sitting_review_rating')}</span><select id={`rating-${booking.id}`} value={rating} onChange={(event) => setRating(Number(event.target.value))}>{[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value}/5</option>)}</select></label><label htmlFor={`comment-${booking.id}`}><span>{t('sitting_review_comment')}</span><textarea id={`comment-${booking.id}`} value={comment} onChange={(event) => setComment(event.target.value)} maxLength={1000} rows={3} placeholder={t('sitting_review_comment_placeholder')} /></label><Button variant="secondary" onClick={() => void review(booking)} disabled={busy}>{t('sitting_review_send')}</Button></div>}</article>)}</div>}
            <section className="reviews" aria-labelledby="reviews-title"><h3 id="reviews-title">{t('sitting_reviews_title')} {average != null && <span>· {average.toFixed(1)}/5</span>}</h3>{reviews.length === 0 ? <p className="muted">{t('sitting_reviews_empty')}</p> : reviews.map((reviewItem) => <article key={reviewItem.id}><strong><Icon name="sparkles" size={15} />{reviewItem.rating}/5</strong>{reviewItem.comment && <p>{reviewItem.comment}</p>}<time>{formatDate(reviewItem.createdAt, lang)}</time></article>)}</section>
          </>)}
      <style jsx>{`
        .booking-card{margin-top:var(--sp-6);padding:var(--sp-6);background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);box-shadow:var(--shadow-sm)}.section-heading{display:flex;align-items:center;gap:var(--sp-3);margin-bottom:var(--sp-5)}.heading-icon{display:flex;align-items:center;justify-content:center;width:2.75rem;height:2.75rem;color:var(--field-label);background:var(--eyebrow-bg);border-radius:var(--r-md)}.section-heading p{margin:0;color:var(--danger);font-family:var(--font-mono);font-size:var(--text-xs);font-weight:700;text-transform:uppercase}.section-heading h2{margin:var(--sp-1) 0 0;font-family:var(--font-heading);font-size:var(--text-xl)}.muted{color:var(--muted)}
        .booking-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--sp-3)}label{display:flex;flex-direction:column;gap:var(--sp-2);color:var(--primary);font-size:var(--text-xs);font-weight:700}.wide,.estimate{grid-column:1/-1}input,textarea,select{width:100%;min-height:var(--touch-target);padding:var(--sp-2) var(--sp-3);color:var(--ink);background:var(--surface-2);border:1px solid var(--field-border);border-radius:var(--r-sm);font:inherit;font-size:var(--text-base)}textarea{resize:vertical}input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--border-focus);outline-offset:1px}.estimate{margin:0;color:var(--primary);font-weight:700}.booking-list{display:grid;gap:var(--sp-3);margin-top:var(--sp-5)}.booking-list>article,.reviews article{padding:var(--sp-4);background:var(--surface-2);border:1px solid var(--line);border-radius:var(--r-md)}.booking-row,.actions{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2);flex-wrap:wrap}.booking-row time{color:var(--muted);font-size:var(--text-base)}.booking-list p{margin:var(--sp-2) 0;color:var(--muted);line-height:1.6;overflow-wrap:anywhere}.booking-list .total{color:var(--ink);font-weight:700}.booking-list :global(a){display:inline-flex;gap:var(--sp-1);min-height:var(--touch-target);align-items:center;color:var(--field-label);font-size:var(--text-base);font-weight:700;text-decoration:none}.actions{justify-content:flex-end}.review-form{display:grid;gap:var(--sp-3);margin-top:var(--sp-3);padding-top:var(--sp-3);border-top:1px solid var(--line)}
        .reviews{margin-top:var(--sp-6);padding-top:var(--sp-5);border-top:1px solid var(--line)}.reviews h3{margin:0 0 var(--sp-3);font-family:var(--font-heading);font-size:var(--text-lg)}.reviews h3 span{color:var(--danger)}.reviews article{margin-top:var(--sp-2)}.reviews article strong{display:inline-flex;align-items:center;gap:var(--sp-1);color:var(--warning)}.reviews article p{margin:var(--sp-2) 0;line-height:1.6}.reviews article time{color:var(--muted);font-size:var(--text-xs)}.inline-error{display:flex;align-items:center;gap:var(--sp-3);padding:var(--sp-4);color:var(--danger);background:var(--alert-bg);border-radius:var(--r-md)}.inline-error div{flex:1}.inline-error p,.inline-error small{display:block;margin:0}.booking-skeleton{display:grid;gap:var(--sp-2)}.booking-skeleton span{height:3rem;background:var(--surface-2);border-radius:var(--r-sm)}
        @media(max-width:640px){.booking-card{padding:var(--sp-4);border-radius:var(--r-md)}.booking-form{grid-template-columns:1fr}.wide,.estimate{grid-column:auto}.inline-error{align-items:flex-start;flex-wrap:wrap}.actions{align-items:stretch;flex-direction:column}.actions :global(.btn-base){width:100%}}
      `}</style>
    </section>
  );
}
