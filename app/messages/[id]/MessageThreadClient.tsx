'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Button from '../../../components/ui/Button';
import AuthWait from '../../../components/ui/AuthWait';
import LoginPanel from '../../../components/ui/LoginPanel';
import Icon from '../../../components/ui/icons';
import { useAuth } from '../../../lib/useAuth';
import { useLanguage } from '../../../lib/i18n';
import { formatDate, formatTime } from '../../../lib/dateTime';
import { fetchConversationById, fetchMessages, sendMessage, subscribeToMessages, otherParticipant, markConversationRead } from '../../../lib/chatService';
import { getErrorMessage } from '../../../lib/utils';
import { conversationListingHref } from '../../../lib/conversationListing';
import { createIdempotencyKey } from '../../../lib/idempotency';
import type { Conversation, Message, PetType } from '../../../lib/types';


function sameCalendarDay(a: string, b: string) {
  const first = new Date(a); const second = new Date(b);
  return first.getFullYear() === second.getFullYear() && first.getMonth() === second.getMonth() && first.getDate() === second.getDate();
}

// Server timestamps share one UTC format, so they sort as text.
function compareMessages(a: Message, b: Message) {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
}

/** The server can drop a live message without closing the connection, so an open thread also asks. */
const CATCH_UP_MS = 15_000;

function mergeMessages(current: Message[], incoming: Message[]) {
  const byId = new Map(current.map(message => [message.id, message]));
  const changed = incoming.some(message => {
    const known = byId.get(message.id);
    return !known || known.readAt !== message.readAt || known.content !== message.content;
  });
  if (!changed) return current;
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort(compareMessages);
}

export default function MessageThreadClient({ id }: { id: string }) {
  const { user } = useAuth();
  return <MessageThreadContent key={JSON.stringify([user?.id, id])} id={id} />;
}

function MessageThreadContent({ id }: { id: string }) {
  const { user, loading: authLoading } = useAuth();
  const { t, lang } = useLanguage();
  const [conv, setConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sendError, setSendError] = useState('');
  const [failedMessage, setFailedMessage] = useState('');
  const [nearBottom, setNearBottom] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const seenIds = useRef(new Set<string>());
  const active = useRef(false);
  const sendPending = useRef(false);
  // Kept until the message is confirmed, so a retry reuses the same ID.
  const attempt = useRef<{ id: string; content: string } | null>(null);
  // Everything up to this message is loaded. Live messages do not move it.
  const syncedTo = useRef<Message | null>(null);
  const lastMessageId = useRef<string | undefined>(undefined);
  const scrollBeforeOlder = useRef<{ top: number; height: number } | null>(null);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const scrollToBottom = useCallback(() => {
    const list = messagesRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, []);

  const receive = useCallback((incoming: Message[]) => {
    for (const message of incoming) seenIds.current.add(message.id);
    setMessages(current => mergeMessages(current, incoming));
    const failed = attempt.current;
    if (failed && !sendPending.current && seenIds.current.has(failed.id)) {
      attempt.current = null;
      setFailedMessage(''); setSendError('');
      setInput(current => current.trim() === failed.content ? '' : current);
    }
  }, []);

  // Realtime never replays what it missed, so fetch back to the last synced message.
  const syncLatest = useCallback(async () => {
    const anchor = syncedTo.current;
    const found: Message[] = [];
    let page = await fetchMessages(id);
    found.unshift(...page.messages);
    while (anchor && active.current && page.hasMore && compareMessages(found[0], anchor) > 0) {
      page = await fetchMessages(id, found[0]);
      found.unshift(...page.messages);
    }
    const newest = found.at(-1);
    if (!active.current || !newest) return;
    if (!anchor) setHasOlder(page.hasMore);
    if (!syncedTo.current || compareMessages(newest, syncedTo.current) > 0) syncedTo.current = newest;
    receive(found);
    if (found.some(message => message.senderId !== user?.id && !message.readAt)) await markConversationRead(id);
  }, [id, receive, user?.id]);

  async function loadOlder() {
    const oldest = messages[0];
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true); setOlderError(false);
    try {
      const page = await fetchMessages(id, oldest);
      if (!active.current) return;
      const list = messagesRef.current;
      if (list) scrollBeforeOlder.current = { top: list.scrollTop, height: list.scrollHeight };
      setHasOlder(page.hasMore);
      receive(page.messages);
    } catch {
      if (active.current) setOlderError(true);
    } finally {
      if (active.current) setLoadingOlder(false);
    }
  }

  function retryLoad() {
    setLoading(true); setError(null); setReloadKey((value) => value + 1);
  }

  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;
    async function load() {
      try {
        const [conversation, page] = await Promise.all([fetchConversationById(id), fetchMessages(id)]);
        if (cancelled) return;
        if (!conversation) { setError(t('chat_not_found')); return; }
        seenIds.current = new Set(page.messages.map((message) => message.id));
        syncedTo.current = page.messages.at(-1) ?? null;
        setConv(conversation); setMessages(page.messages); setHasOlder(page.hasMore); setError(null);
        void markConversationRead(id).catch(() => undefined);
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err, t('thread_load_error')));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [id, user, authLoading, reloadKey, t]);

  useEffect(() => {
    if (!conv) return;
    let subscribed = true;
    const unsubscribe = subscribeToMessages(conv.id, (message) => {
      if (!subscribed) return;
      receive([message]);
      if (user && message.senderId !== user.id) void markConversationRead(conv.id).catch(() => undefined);
    }, sync);
    // A failed catch-up is repeated by the timer or the next reconnect, focus or online event.
    function sync() { if (subscribed) void syncLatest().catch(() => undefined); }
    const onVisible = () => { if (document.visibilityState === 'visible') sync(); };
    let checking = false;
    const timer = setInterval(() => {
      if (checking || document.visibilityState !== 'visible') return;
      checking = true;
      void syncLatest().catch(() => undefined).finally(() => { checking = false; });
    }, CATCH_UP_MS);
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      subscribed = false; unsubscribe(); clearInterval(timer);
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [conv, user, receive, syncLatest]);

  useLayoutEffect(() => {
    const list = messagesRef.current;
    const previous = scrollBeforeOlder.current;
    scrollBeforeOlder.current = null;
    const latest = messages.at(-1);
    const isNew = latest?.id !== lastMessageId.current;
    lastMessageId.current = latest?.id;
    if (list && previous) list.scrollTop = previous.top + list.scrollHeight - previous.height;
    else if (nearBottom || (isNew && latest?.senderId === user?.id)) scrollToBottom();
  }, [messages, nearBottom, scrollToBottom, user?.id]);

  async function handleSend(text?: string) {
    const trimmed = (text ?? input).trim();
    if (!trimmed || trimmed.length > 2000 || sendPending.current || !conv || !active.current) return;
    if (attempt.current?.content !== trimmed) attempt.current = { id: createIdempotencyKey(), content: trimmed };
    const { id: messageId } = attempt.current;
    sendPending.current = true;
    setSending(true); setInput(''); setSendError(''); setFailedMessage('');
    try {
      const message = await sendMessage(conv.id, trimmed, messageId);
      if (!active.current) return;
      attempt.current = null;
      receive([message]);
      inputRef.current?.focus();
    } catch (err) {
      // Live delivery can confirm the message even when its response is lost.
      if (seenIds.current.has(messageId)) attempt.current = null;
      else if (active.current) { setInput(trimmed); setFailedMessage(trimmed); setSendError(getErrorMessage(err, t('thread_send_error'))); }
    } finally {
      sendPending.current = false;
      if (active.current) setSending(false);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void handleSend(); }
  }

  function handleMessageScroll() {
    const node = messagesRef.current;
    if (!node) return;
    setNearBottom(node.scrollHeight - node.scrollTop - node.clientHeight < 96);
  }

  const formatDay = (value: string) => {
    const date = new Date(value); const today = new Date(); const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
    if (sameCalendarDay(value, today.toISOString())) return t('thread_today');
    if (sameCalendarDay(value, yesterday.toISOString())) return t('thread_yesterday');
    return formatDate(date, lang, { year: date.getFullYear() !== today.getFullYear() });
  };
  const petTypeLabel = (type: PetType) => type === 'Нохой' ? t('type_dog') : type === 'Муур' ? t('type_cat') : t('type_other');

  const signIn = <div className="page-shell page-shell--narrow"><LoginPanel title={t('thread_login_title')} description={t('thread_login_desc')}><Button as="link" href="/messages" variant="secondary"><Icon name="arrowLeft" size={17} />{t('thread_back')}</Button></LoginPanel></div>;
  if (authLoading || !user) return <AuthWait loading={authLoading} outline={<ThreadSkeleton label={t('detail_loading')} />} guest={signIn} />;
  if (loading) return <ThreadSkeleton label={t('detail_loading')} />;
  if (error) return <div className="page-shell page-shell--narrow"><div className="state-panel state-panel--error" role="alert"><span className="state-panel__icon"><Icon name="alert" size={28} /></span><h2>{t('thread_load_error')}</h2><p>{error}</p><div className="thread-error-actions"><Button variant="secondary" onClick={retryLoad}>{t('thread_retry')}</Button><Button as="link" href="/messages" variant="secondary">{t('thread_back')}</Button></div></div><style jsx>{`.thread-error-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:var(--sp-2);margin-top:var(--sp-3)}`}</style></div>;
  if (!conv) return null;

  const petName = conv.pet ? `${petTypeLabel(conv.pet.type)}${conv.pet.name ? ` — ${conv.pet.name}` : ''}` : conv.adoptionId ? t('nav_adoptions') : conv.sittingId ? t('sitting_badge') : t('chat_deleted_pet');
  const listingHref = conversationListingHref(conv);
  const other = otherParticipant(conv, user.id);
  const initial = other.charAt(0).toUpperCase();

  return (
    <div className="chat-page page-shell page-shell--narrow">
      <header className="chat-header" aria-label={t('thread_header_label')}>
        <Link href="/messages" className="chat-back" aria-label={t('thread_back')}><Icon name="arrowLeft" size={20} /></Link>
        <span className="participant-avatar" aria-hidden="true">{initial}</span>
        <div className="chat-header-info"><h1 className="chat-other">{other}</h1>{listingHref ? <Link href={listingHref} className="chat-pet-link"><span className="chat-pet-thumb">{conv.pet?.photoURL ? <Image src={conv.pet.photoURL} alt="" fill sizes="36px" className="chat-pet-photo" /> : <Icon name="paw" size={18} />}</span><span><small>{t('thread_listing_label')}</small><span className="chat-pet-name">{petName}</span></span></Link> : <span className="removed-listing"><Icon name="info" size={14} />{t('chat_deleted_pet')}</span>}</div>
        {conv.pet?.resolved && <span className="header-status"><Icon name="check" size={13} />{t('messages_resolved')}</span>}
      </header>

      {!listingHref && <aside className="removed-notice"><Icon name="info" size={17} /><p>{t('thread_removed_notice')}</p></aside>}

      <div className="chat-body">
        <div ref={messagesRef} className="chat-messages" role="log" aria-live="polite" aria-relevant="additions" aria-label={t('thread_messages_label')} onScroll={handleMessageScroll}>
          {hasOlder && <div className="older-messages"><Button size="sm" variant="secondary" onClick={() => void loadOlder()} disabled={loadingOlder} aria-busy={loadingOlder}>{t('thread_load_older')}</Button>{olderError && <p role="alert">{t('report_try_connection')}</p>}</div>}
          {messages.length === 0 && <div className="chat-empty"><span aria-hidden="true"><Icon name="message" size={28} /></span><h2>{t('thread_empty_title')}</h2><p>{t('thread_empty_desc')}</p></div>}
          {messages.map((message, index) => {
            const own = message.senderId === user.id;
            const showDay = index === 0 || !sameCalendarDay(messages[index - 1].createdAt, message.createdAt);
            return <div key={message.id} className="message-row">{showDay && <div className="day-divider" role="separator"><span>{formatDay(message.createdAt)}</span></div>}<article className={`bubble ${own ? 'own' : 'other'}`} aria-label={own ? t('thread_sent') : other}><p>{message.content}</p><footer><time dateTime={message.createdAt}>{formatTime(message.createdAt, lang)}</time>{own && <span className={message.readAt ? 'read' : ''}><Icon name="check" size={12} />{message.readAt ? t('thread_read') : t('thread_sent')}</span>}</footer></article></div>;
          })}
        </div>
        {!nearBottom && <button type="button" className="jump-latest" onClick={() => { scrollToBottom(); setNearBottom(true); }}><Icon name="arrowRight" size={16} />{t('thread_new_messages')}</button>}
      </div>

      {!conv.sittingId && !conv.pet?.resolved && <p className="pay-warning"><Icon name="shield" size={16} aria-hidden="true" />{t('pay_warning')}</p>}
      <form className="chat-composer" onSubmit={(event) => { event.preventDefault(); void handleSend(); }}>
        {sendError && <div className="send-error" role="alert"><Icon name="alert" size={18} /><div><strong>{t('thread_send_error')}</strong><p>{sendError}</p></div>{failedMessage && <Button size="sm" variant="secondary" onClick={() => void handleSend(failedMessage)}>{t('thread_retry_send')}</Button>}</div>}
        <label htmlFor="chat-message" className="composer-label">{t('thread_input_label')}</label>
        <div className="composer-row"><textarea ref={inputRef} id="chat-message" value={input} onChange={(event) => { setInput(event.target.value); if (sendError) setSendError(''); }} onKeyDown={handleKeyDown} placeholder={t('chat_input_placeholder')} maxLength={2000} rows={2} disabled={sending} aria-describedby="chat-input-hint" /><button type="submit" disabled={!input.trim() || sending} className="chat-send-btn" aria-label={sending ? t('chat_sending') : t('chat_submit')} aria-busy={sending}>{sending ? <Icon name="sparkles" size={20} className="spin" /> : <Icon name="arrowRight" size={20} />}</button></div>
        <div className="composer-meta"><span id="chat-input-hint">{t('thread_input_hint')}</span><span className={input.length > 1800 ? 'near-limit' : undefined}>{input.length}/2000</span></div>
        <p className="private-note"><Icon name="shield" size={13} />{t('thread_private_note')}</p>
      </form>

      <style jsx>{`
        .older-messages{display:flex;align-items:center;flex-direction:column;gap:var(--sp-1);margin-bottom:var(--sp-3)}.older-messages p{margin:0;color:var(--danger);font-size:var(--text-xs)}
        .pay-warning{display:flex;flex:none;gap:var(--sp-2);margin:0;padding:var(--sp-2) var(--sp-4);color:var(--text-secondary);background:var(--surface-3);font-size:var(--text-xs);line-height:1.45}.pay-warning :global(svg){flex:none;margin-top:1px;color:var(--field-label)}
        .chat-page{display:flex;position:relative;width:100%;max-width:48rem;height:calc(100dvh - var(--nav-h) - var(--sp-6) - var(--safe-bottom));margin:0 auto;overflow:hidden;flex-direction:column;background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);}.chat-header{display:flex;align-items:center;gap:var(--sp-3);min-height:5rem;padding:var(--sp-3) var(--sp-4);flex:0 0 auto;background:var(--card);border-bottom:1px solid var(--border-subtle);}:global(.chat-back){display:flex;align-items:center;justify-content:center;min-width:var(--touch-target);min-height:var(--touch-target);color:var(--field-label);background:var(--eyebrow-bg);border-radius:var(--r-sm);text-decoration:none}:global(.chat-back):focus-visible,:global(.chat-pet-link):focus-visible,.jump-latest:focus-visible,.chat-send-btn:focus-visible{outline:2px solid var(--border-focus);outline-offset:2px}.participant-avatar{display:flex;align-items:center;justify-content:center;width:2.75rem;height:2.75rem;flex:0 0 auto;color:var(--field-label);background:var(--eyebrow-bg);border-radius:50%;font-weight:700}.chat-header-info{display:flex;min-width:0;flex:1;flex-direction:column;gap:3px}.chat-other{overflow:hidden;margin:0;color:var(--ink);font-family:var(--font-body);font-size:var(--text-base);font-weight:700;letter-spacing:0;line-height:1.4;text-overflow:ellipsis;text-transform:capitalize;white-space:nowrap}:global(.chat-pet-link){display:flex;align-items:center;gap:var(--sp-2);min-height:var(--touch-target);width:max-content;max-width:100%;color:var(--field-label);text-decoration:none}.chat-pet-thumb{position:relative;display:flex;align-items:center;justify-content:center;width:2.25rem;height:2.25rem;overflow:hidden;flex:0 0 auto;background:var(--thumb-bg);border-radius:var(--r-sm)}.chat-pet-thumb :global(.chat-pet-photo){object-fit:cover}:global(.chat-pet-link)>span:last-child{display:flex;min-width:0;flex-direction:column}:global(.chat-pet-link) small{color:var(--muted);font-size:var(--text-xs)}.chat-pet-name{overflow:hidden;font-size:var(--text-xs);font-weight:600;text-overflow:ellipsis;white-space:nowrap}.removed-listing{display:inline-flex;align-items:center;gap:var(--sp-1);color:var(--muted);font-size:var(--text-xs)}.header-status{display:inline-flex;align-items:center;gap:var(--sp-1);padding:5px 8px;color:var(--success);background:var(--success-bg);border-radius:var(--r-pill);font-size:var(--text-xs);font-weight:700;white-space:nowrap}.removed-notice{display:flex;align-items:flex-start;gap:var(--sp-2);padding:var(--sp-2) var(--sp-4);color:var(--ink);background:color-mix(in srgb,var(--warning) 22%,var(--card));font-size:var(--text-xs)}.removed-notice p{margin:0}.chat-body{position:relative;display:flex;min-height:0;flex:1}.chat-messages{display:flex;width:100%;overflow-y:auto;flex-direction:column;gap:var(--sp-2);padding:var(--sp-5);scrollbar-gutter:stable;background:var(--surface-1);overscroll-behavior:contain}.message-row{display:contents}.day-divider{display:flex;align-items:center;gap:var(--sp-3);margin:var(--sp-2) 0;color:var(--muted);font-size:var(--text-xs)}.day-divider::before,.day-divider::after{height:1px;flex:1;background:var(--line);content:''}.day-divider span{padding:4px 8px;background:var(--card);border:1px solid var(--line);border-radius:var(--r-pill);white-space:nowrap}.bubble{width:max-content;max-width:min(82%,34rem);padding:var(--sp-3) var(--sp-4);color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);border-bottom-left-radius:var(--r-sm);box-shadow:var(--shadow-xs)}.bubble.own{align-self:flex-end;color:var(--text-primary);background:var(--eyebrow-bg);border-color:color-mix(in srgb,var(--primary) 25%,var(--border-subtle));border-bottom-right-radius:var(--r-sm);border-bottom-left-radius:var(--r-lg)}.bubble.other{align-self:flex-start}.bubble p{margin:0;overflow-wrap:anywhere;font-size:var(--text-base);line-height:1.65;white-space:pre-wrap}.bubble footer{display:flex;align-items:center;justify-content:flex-end;gap:var(--sp-2);margin-top:var(--sp-1);font-size:var(--text-xs);opacity:.76}.bubble footer span{display:inline-flex;align-items:center;gap:2px}.bubble.own footer span.read{font-weight:700;opacity:1}.jump-latest{position:absolute;right:50%;bottom:var(--sp-3);display:flex;align-items:center;gap:var(--sp-1);min-height:2.25rem;padding:var(--sp-2) var(--sp-3);color:var(--field-label);background:var(--card);border:1px solid var(--line);border-radius:var(--r-pill);box-shadow:var(--shadow-md);font:700 var(--text-xs) var(--font-body);cursor:pointer;transform:translateX(50%)}.jump-latest :global(svg){transform:rotate(90deg)}.chat-empty{margin:auto;padding:var(--sp-6);color:var(--muted);text-align:center}.chat-empty>span{display:flex;align-items:center;justify-content:center;width:4rem;height:4rem;margin:0 auto var(--sp-3);color:var(--field-label);background:var(--eyebrow-bg);border-radius:50%}.chat-empty h2{margin:0 0 var(--sp-2);color:var(--ink);font-size:var(--text-lg)}.chat-empty p{max-width:24rem;margin:0;font-size:var(--text-base);line-height:1.6}.chat-composer{flex:0 0 auto;padding:var(--sp-3) var(--sp-4) calc(var(--sp-3) + var(--safe-bottom));background:var(--card);border-top:1px solid var(--line)}.composer-label{display:block;margin-bottom:var(--sp-1);color:var(--ink);font-size:var(--text-xs);font-weight:700}.composer-row{display:flex;align-items:flex-end;gap:var(--sp-2);padding:var(--sp-2);background:var(--surface-2);border:1px solid var(--field-border);border-radius:var(--r-lg)}.composer-row:focus-within{outline:2px solid var(--border-focus);outline-offset:1px}.composer-row textarea{width:100%;min-height:2.75rem;max-height:8rem;padding:var(--sp-2);color:var(--ink);background:transparent;border:0;outline:0;resize:vertical;font:var(--text-base) var(--font-body);line-height:1.5}.chat-send-btn{display:flex;align-items:center;justify-content:center;width:var(--touch-target);height:var(--touch-target);flex:0 0 auto;color:var(--text-on-accent);background:var(--primary-dark);border:0;border-radius:var(--r-sm);cursor:pointer;transition:transform var(--dur-fast) var(--ease-out),opacity var(--dur-fast) var(--ease-out)}.chat-send-btn:hover:not(:disabled){background:color-mix(in srgb,var(--primary-dark) 88%,#000)}.chat-send-btn:disabled{opacity:.48;cursor:not-allowed}.composer-meta{display:flex;justify-content:space-between;gap:var(--sp-3);margin-top:var(--sp-1);color:var(--muted);font-size:var(--text-xs)}.private-note{display:flex;align-items:center;justify-content:center;gap:var(--sp-1);margin:var(--sp-2) 0 0;color:var(--muted);font-size:var(--text-xs)}.send-error{display:flex;align-items:flex-start;gap:var(--sp-2);margin-bottom:var(--sp-2);padding:var(--sp-3);color:var(--danger);background:var(--alert-bg);border-radius:var(--r-md)}.send-error>div{min-width:0;flex:1}.send-error strong,.send-error p{display:block;margin:0}.send-error p{margin-top:2px;font-size:var(--text-xs)}:global(.spin){animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
        @media(max-width:700px){.chat-page{width:calc(100% + 2 * var(--sp-4));margin-inline:calc(-1 * var(--sp-4));height:calc(100dvh - var(--nav-h) - var(--sp-4) - var(--safe-bottom));border-right:0;border-left:0;border-radius:0}.chat-header{min-height:4.5rem;padding:var(--sp-2) var(--sp-3)}.participant-avatar{width:2.5rem;height:2.5rem;background:var(--eyebrow-bg);color:var(--field-label);}.chat-messages{padding:var(--sp-4)}.bubble{max-width:90%;padding:var(--sp-3)}.chat-composer{padding:var(--sp-3) var(--sp-3) calc(var(--sp-3) + var(--safe-bottom))}.header-status{font-size:0}.header-status :global(svg){width:15px;height:15px}}@media(max-width:430px){.participant-avatar{display:none;background:var(--eyebrow-bg);color:var(--field-label);}.chat-pet-thumb{display:none}.composer-meta>span:first-child{max-width:75%}
        /* A touch keyboard has no Shift + Enter; the count matters only near the end. */
        @media(hover:none) and (pointer:coarse){.composer-meta>span:not(.near-limit){display:none}.composer-meta{justify-content:flex-end}}
        .private-note{display:none}.send-error{align-items:stretch;flex-direction:column}.send-error :global(.btn-base){width:100%}}@media(prefers-reduced-motion:reduce){.chat-send-btn{transition:none}:global(.spin){animation:none}.jump-latest{scroll-behavior:auto}}
      `}</style>
    </div>
  );
}

function ThreadSkeleton({ label }: { label: string }) {
  return <div role="status" className="thread-skeleton page-shell page-shell--narrow" aria-busy="true" aria-label={label}><span className="sr-only">{label}</span><div className="skeleton-header"><span /><div><span /><span /></div></div><div className="skeleton-messages"><span className="other" /><span className="own" /><span className="other short" /><span className="own short" /></div><div className="skeleton-composer" /><style jsx>{`.thread-skeleton{display:flex;height:calc(100dvh - var(--nav-h) - var(--sp-6) - var(--safe-bottom));overflow:hidden;flex-direction:column;background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg)}.skeleton-header{display:flex;align-items:center;gap:var(--sp-3);padding:var(--sp-4);border-bottom:1px solid var(--line)}.skeleton-header>span{width:2.75rem;height:2.75rem;background:var(--surface-3);border-radius:50%}.skeleton-header>div{display:flex;width:45%;flex-direction:column;gap:var(--sp-2)}.skeleton-header>div span{height:10px;background:var(--surface-3);border-radius:var(--r-pill)}.skeleton-header>div span:last-child{width:70%}.skeleton-messages{display:flex;flex:1;flex-direction:column;gap:var(--sp-4);padding:var(--sp-5);background:var(--surface-2)}.skeleton-messages span{width:56%;height:4rem;background:var(--surface-3);border-radius:var(--r-lg)}.skeleton-messages .own{align-self:flex-end}.skeleton-messages .short{width:38%;height:3rem}.skeleton-composer{height:7rem;margin:var(--sp-3);background:var(--surface-3);border-radius:var(--r-lg)}@media(max-width:700px){.thread-skeleton{width:calc(100% + 2 * var(--sp-4));margin-inline:calc(-1 * var(--sp-4));height:calc(100dvh - var(--nav-h) - var(--sp-4) - var(--safe-bottom));border-right:0;border-left:0;border-radius:0}.skeleton-messages{padding:var(--sp-4)}}`}</style></div>;
}
