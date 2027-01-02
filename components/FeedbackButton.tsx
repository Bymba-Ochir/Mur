'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { FEEDBACK_CATEGORIES, FEEDBACK_CONTACT_MAX_LENGTH, FEEDBACK_MAX_LENGTH, FEEDBACK_MIN_LENGTH, feedbackContact, feedbackPage, isFeedbackCategory } from '../lib/feedback';
import { useLanguage } from '../lib/i18n';
import { idempotencyHeaders, resolveIdempotencyAttempt, type IdempotencyAttempt } from '../lib/idempotency';
import { useToast } from './Toast';
import Button from './ui/Button';
import { Input, Select, Textarea } from './ui/Input';
import Modal from './ui/Modal';
import Icon from './ui/icons';

const FeedbackContext = createContext<{ open: boolean; show: () => void } | null>(null);

export default function FeedbackButton({ fullWidth = false, onOpen }: { fullWidth?: boolean; onOpen?: () => void }) {
  const feedback = useContext(FeedbackContext);
  const { t } = useLanguage();
  if (!feedback) throw new Error('FeedbackButton requires FeedbackProvider');

  return (
    <Button variant="ghost" size="sm" fullWidth={fullWidth} aria-haspopup="dialog" aria-expanded={feedback.open} onClick={() => { onOpen?.(); feedback.show(); }}>
      <Icon name="bulb" size={16} aria-hidden="true" />
      {t('feedback_title')}
    </Button>
  );
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const showToast = useToast();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<(typeof FEEDBACK_CATEGORIES)[number]>('suggestion');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [contactError, setContactError] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const pageAtOpen = useRef('/');
  const inFlight = useRef(false);
  const attempt = useRef<IdempotencyAttempt | null>(null);

  const show = useCallback(() => {
    pageAtOpen.current = feedbackPage(pathname);
    setOpen(true);
  }, [pathname]);
  const feedback = useMemo(() => ({ open, show }), [open, show]);

  const close = useCallback(() => {
    if (!inFlight.current) setOpen(false);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    if (message.trim().length < FEEDBACK_MIN_LENGTH) {
      setError(t('feedback_min_length'));
      return;
    }
    const replyTo = feedbackContact(contact);
    if (replyTo === null) {
      setContactError(t('feedback_contact_invalid'));
      document.getElementById('feedback-contact')?.focus();
      return;
    }
    inFlight.current = true;
    setSending(true);
    setError('');
    try {
      const body = JSON.stringify({ category, message: message.trim(), page: pageAtOpen.current, ...(replyTo && { contact: replyTo }) });
      attempt.current = resolveIdempotencyAttempt(attempt.current, body);
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...idempotencyHeaders(attempt.current.key) },
        body,
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        setError(t(response.status === 429 ? 'feedback_limited' : 'feedback_send_error'));
        return;
      }
      attempt.current = null;
      setCategory('suggestion');
      setMessage('');
      setContact('');
      setOpen(false);
      showToast(t(replyTo ? 'feedback_thanks_reply' : 'feedback_thanks'), 'success');
    } catch {
      setError(t('feedback_send_error'));
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return (
    <FeedbackContext.Provider value={feedback}>
      {children}
      <Modal open={open} onClose={close} title={t('feedback_title')} closeLabel={t('close')} width="md">
        <form className="feedback-form" onSubmit={submit}>
          <p className="feedback-intro">{t('feedback_intro')}</p>
          <Select id="feedback-category" label={t('feedback_category')} value={category} disabled={sending} onChange={(event) => {
            if (isFeedbackCategory(event.target.value)) setCategory(event.target.value);
          }}>
            {FEEDBACK_CATEGORIES.map((value) => <option key={value} value={value}>{t(`feedback_${value}`)}</option>)}
          </Select>
          <Textarea id="feedback-message" label={t('feedback_message')} hint={t('feedback_privacy_hint')}
            value={message} rows={5} required minLength={FEEDBACK_MIN_LENGTH} maxLength={FEEDBACK_MAX_LENGTH}
            disabled={sending} onChange={(event) => { setMessage(event.target.value); setError(''); }} />
          <Input id="feedback-contact" label={t('feedback_contact')} hint={t('feedback_contact_hint')} error={contactError || undefined}
            value={contact} maxLength={FEEDBACK_CONTACT_MAX_LENGTH} autoComplete="email" autoCapitalize="none" spellCheck={false}
            disabled={sending} onChange={(event) => { setContact(event.target.value); setContactError(''); }} />
          {error && <p className="feedback-error" role="alert">{error}</p>}
          <Button type="submit" disabled={sending} aria-busy={sending} fullWidth>
            {t(sending ? 'feedback_sending' : 'feedback_send')}
          </Button>
        </form>
      </Modal>
      <style jsx>{`
        .feedback-form { display: grid; gap: var(--sp-3); }
        .feedback-intro { margin: 0; color: var(--text-secondary); font-size: var(--text-base); line-height: 1.6; }
        .feedback-form .feedback-error { color: var(--danger); }
      `}</style>
    </FeedbackContext.Provider>
  );
}
