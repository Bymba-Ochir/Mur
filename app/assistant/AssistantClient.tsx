'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Icon from '../../components/ui/icons';
import Button from '../../components/ui/Button';
import { useLanguage } from '../../lib/i18n';
import { getAssistantReply } from '../../lib/assistant/engine';
import { relativeTime } from '../../lib/relativeTime';
import type { AssistantSource } from '../../lib/assistant/types';

interface Message { id: string; role: 'user' | 'assistant'; text: string; severity?: 'info' | 'caution' | 'emergency'; timestamp: Date; sources?: AssistantSource[]; confidence?: 'high' | 'medium' | 'low'; }

export default function AssistantClient({ embedded = false }: { embedded?: boolean }) {
  const { t, lang } = useLanguage();
  const [messages, setMessages] = useState<Message[]>([{ id: 'greeting', role: 'assistant', text: '', severity: 'info', timestamp: new Date() }]);
  const [input, setInput] = useState(''); const [thinking, setThinking] = useState(false); const [petType, setPetType] = useState<'Нохой' | 'Муур' | ''>(''); const [petAge, setPetAge] = useState(''); const [contextOpen, setContextOpen] = useState(false);
  const [feedback, setFeedback] = useState<Record<string, 'up' | 'down'>>({}); const [sendError, setSendError] = useState(''); const [failedQuestion, setFailedQuestion] = useState('');
  const conversationRef = useRef<HTMLElement>(null); const inputRef = useRef<HTMLTextAreaElement>(null); const msgIdRef = useRef(0);
  const suggestions = [t('assistant_suggestion_food'), t('assistant_suggestion_vaccine'), t('assistant_suggestion_care'), t('assistant_suggestion_chocolate'), t('assistant_suggestion_diarrhea'), t('assistant_suggestion_ticks')];

  useEffect(() => {
    const conversation = conversationRef.current;
    if (!conversation) return;
    // A long answer is read from its first line, not from its end.
    const answer = !thinking && !sendError && messages.at(-1)?.role === 'assistant' ? conversation.querySelector<HTMLElement>('article:last-of-type') : null;
    const gap = answer ? answer.getBoundingClientRect().top - conversation.getBoundingClientRect().top - 16 : conversation.scrollHeight;
    conversation.scrollTop = messages.length > 1 ? conversation.scrollTop + gap : 0;
  }, [messages, thinking, sendError]);

  async function handleSend(text?: string) {
    const question = (text ?? input).trim(); if (!question || thinking || question.length > 1000) return;
    msgIdRef.current += 1; const userMessage: Message = { id: `user-${msgIdRef.current}`, role: 'user', text: question, timestamp: new Date() };
    setMessages((current) => [...current, userMessage]); setInput(''); setSendError(''); setFailedQuestion(''); setThinking(true);
    try {
      const reply = await getAssistantReply(question, lang, { type: petType, age: petAge.trim() }); msgIdRef.current += 1;
      setMessages((current) => [...current, { id: `bot-${msgIdRef.current}`, role: 'assistant', text: reply.text, severity: reply.severity, timestamp: new Date(), sources: reply.sources, confidence: reply.confidence }]);
    } catch {
      setSendError(t('assistant_fallback')); setFailedQuestion(question);
    } finally { setThinking(false); inputRef.current?.focus(); }
  }

  function clearConversation() { setMessages([{ id: 'greeting', role: 'assistant', text: '', severity: 'info', timestamp: new Date() }]); setFeedback({}); setSendError(''); setFailedQuestion(''); setInput(''); inputRef.current?.focus(); }
  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <div className={`assistant-page${embedded ? ' embedded' : ' page-shell page-shell--narrow'}${messages.length === 1 && !thinking ? ' starting' : ''}${contextOpen ? ' context-open' : ''}`}>
      {!embedded && <header className="assistant-header"><Link href="/" className="back-link" aria-label={t('assistant_back')}><Icon name="arrowLeft" size={20} /></Link><span className="header-icon" aria-hidden="true"><Icon name="bot" size={22} /></span><div className="header-info"><p className="eyebrow">{t('assistant_eyebrow')}</p><h1>{t('assistant_title')}</h1><p>{t('assistant_desc')}</p></div>{messages.length > 1 && <Button variant="ghost" onClick={clearConversation} className="clear-button">{t('assistant_clear')}</Button>}</header>}

      <section ref={conversationRef} className="conversation" role="log" aria-live="polite" aria-relevant="additions" aria-label={t('assistant_conversation_label')} tabIndex={0}>
        {messages.map((message) => {
          const displayText = message.id === 'greeting' ? t('assistant_greeting') : message.text;
          const severityLabel = message.severity === 'emergency' ? t('assistant_emergency_badge') : message.severity === 'caution' ? t('assistant_caution_badge') : t('assistant_general_badge');
          return <article key={message.id} className={`message ${message.role === 'user' ? 'user' : 'assistant'}`} aria-label={message.role === 'user' ? t('assistant_message_label') : severityLabel}>
            {message.role === 'assistant' && <span className="avatar" aria-hidden="true"><Icon name="bot" size={18} /></span>}
            <div className={`message-content ${message.severity || 'info'}`}>
              {message.role === 'assistant' && message.id !== 'greeting' && <span className="severity-label"><Icon name={message.severity === 'emergency' ? 'alert' : message.severity === 'caution' ? 'info' : 'sparkles'} size={13} />{severityLabel}</span>}
              <p className="message-text">{displayText}</p>
              {message.role === 'assistant' && message.sources && message.sources.length > 0 && <div className="sources"><strong>{t('assistant_sources')}</strong>{message.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}<Icon name="externalLink" size={14} /></a>)}</div>}
              {message.role === 'assistant' && message.id !== 'greeting' && <div className="message-meta"><div className="feedback" role="group" aria-label={t('assistant_feedback')}><button type="button" className={feedback[message.id] === 'up' ? 'active' : ''} onClick={() => setFeedback((current) => ({ ...current, [message.id]: 'up' }))} aria-pressed={feedback[message.id] === 'up'} aria-label={t('assistant_helpful')}><Icon name="thumb" size={16} /></button><button type="button" className={`down${feedback[message.id] === 'down' ? ' active' : ''}`} onClick={() => setFeedback((current) => ({ ...current, [message.id]: 'down' }))} aria-pressed={feedback[message.id] === 'down'} aria-label={t('assistant_not_helpful')}><Icon name="thumb" size={16} /></button>{message.confidence && <span>{t(`assistant_confidence_${message.confidence}`)}</span>}</div><time dateTime={message.timestamp.toISOString()}>{relativeTime(message.timestamp.toISOString(), lang)}</time></div>}
              {message.role === 'user' && <time className="user-time" dateTime={message.timestamp.toISOString()}>{relativeTime(message.timestamp.toISOString(), lang)}</time>}
            </div>
          </article>;
        })}
        {thinking && <article className="message assistant" aria-label={t('assistant_typing')}><span className="avatar" aria-hidden="true"><Icon name="bot" size={18} /></span><div className="message-content info"><p className="typing"><span /><span /><span /><span className="sr-only">{t('assistant_typing')}</span></p></div></article>}
        {sendError && <div className="send-error" role="alert"><Icon name="alert" size={20} /><div><strong>{t('assistant_error_title')}</strong><p>{sendError}</p></div>{failedQuestion && <Button variant="secondary" onClick={() => void handleSend(failedQuestion)}>{t('assistant_retry')}</Button>}</div>}
        {messages.length === 1 && !thinking && <section className="suggestions" aria-labelledby="assistant-suggestions-title"><h2 id="assistant-suggestions-title">{t('assistant_suggestions_title')}</h2><div>{suggestions.map((question) => <button key={question} type="button" onClick={() => void handleSend(question)}><Icon name="sparkles" size={15} />{question}</button>)}</div></section>}
      </section>

      <form className="composer" onSubmit={(event) => { event.preventDefault(); void handleSend(); }}>
        <div className="message-field">
          <label className="sr-only" htmlFor="assistant-message">{t('assistant_message_label')}</label>
          <textarea
            ref={inputRef} id="assistant-message" value={input} onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown} placeholder={t('assistant_input_placeholder')} disabled={thinking}
            maxLength={1000} rows={1} aria-describedby="assistant-health-notice assistant-input-hint"
          />
          <button type="submit" disabled={!input.trim() || thinking} aria-label={t('assistant_send')}>
            {thinking ? <Icon name="sparkles" size={20} className="spin" /> : <Icon name="arrowRight" size={20} />}
          </button>
        </div>
        <p id="assistant-health-notice" className="disclaimer">
          <Icon name="shield" size={16} aria-hidden="true" />
          <span><strong>{t('assistant_disclaimer_short')}</strong> <span className="disclaimer-extra">{t('assistant_disclaimer')}</span></span>
        </p>
        <div className="input-footer"><p id="assistant-input-hint">{t('assistant_input_hint')}</p>{input.length > 800 && <span>{input.length}/1000</span>}</div>
        <details className="context-disclosure" onToggle={(event) => setContextOpen(event.currentTarget.open)}>
          <summary>{t('assistant_pet_context')}</summary>
          <div className="pet-context">
            <label htmlFor="assistant-pet-type">
              <span>{t('assistant_pet_type')}</span>
              <select id="assistant-pet-type" value={petType} onChange={(event) => setPetType(event.target.value as 'Нохой' | 'Муур' | '')}>
                <option value="">{t('assistant_pet_type_none')}</option>
                <option value="Нохой">{t('type_dog')}</option>
                <option value="Муур">{t('type_cat')}</option>
              </select>
            </label>
            <label htmlFor="assistant-pet-age">
              <span>{t('assistant_pet_age')}</span>
              <span className="age-field">
                <input
                  id="assistant-pet-age" type="number" min="0" max="40" step="0.1" inputMode="decimal"
                  value={petAge} onChange={(event) => setPetAge(event.target.value)}
                  onInvalid={(event) => { const details = event.currentTarget.closest('details'); if (details) details.open = true; }}
                />
                <small>{t('assistant_age_unit')}</small>
              </span>
            </label>
          </div>
          <p className="context-hint">{t('assistant_context_hint')}</p>
        </details>
      </form>

      <style jsx>{`
        .assistant-page{display:flex;flex-direction:column;width:100%;max-width:52rem;height:calc(100dvh - var(--nav-h) - var(--sp-6) - var(--safe-bottom));margin:0 auto;overflow:hidden;background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);}.assistant-page.embedded{--assistant-top:308px;--room:calc(100dvh - var(--assistant-top) - var(--safe-bottom));max-width:none;height:clamp(22rem,var(--room),45rem);margin:0;border-radius:var(--r-lg)}
        .assistant-header{display:flex;align-items:center;gap:var(--sp-3);padding:var(--sp-4) var(--sp-5);background:var(--card);border-bottom:1px solid var(--border-subtle);flex:0 0 auto}:global(.back-link),.header-icon{display:flex;align-items:center;justify-content:center;width:var(--touch-target);height:var(--touch-target);color: var(--field-label);background:var(--eyebrow-bg);border-radius:var(--r-sm)}:global(.back-link){text-decoration:none}:global(.back-link):focus-visible{outline:2px solid var(--border-focus);outline-offset:2px}.header-icon{color:var(--clinic);background:color-mix(in srgb,var(--clinic) 12%,var(--card))}.header-info{flex:1;min-width:0}.header-info .eyebrow{margin:0 0 2px;font-size:var(--text-xs)}.header-info h1{margin:0;color:var(--ink);font-family:var(--font-display);font-size:var(--text-xl);line-height:var(--lh-tight)}.header-info>p:last-child{margin:var(--sp-1) 0 0;color:var(--muted);font-size:var(--text-xs)}
        .conversation{display:flex;flex:1;min-height:0;flex-direction:column;gap:var(--sp-4);overflow-y:auto;padding:var(--sp-4);background:var(--surface-1)}.message{display:flex;align-items:flex-start;gap:var(--sp-2);max-width:88%}.message.user{align-self:flex-end}.message.assistant{align-self:flex-start}.avatar{display:flex;align-items:center;justify-content:center;width:2rem;height:2rem;flex:0 0 auto;color: var(--field-label);background:var(--eyebrow-bg);border-radius:50%}.message-content{min-width:0;padding:var(--sp-3) var(--sp-4);color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);border-bottom-left-radius:var(--r-sm);box-shadow:var(--shadow-xs)}.message.user .message-content{color:var(--text-primary);background:var(--eyebrow-bg);border-color:color-mix(in srgb,var(--primary) 25%,var(--border-subtle));border-bottom-right-radius:var(--r-sm);border-bottom-left-radius:var(--r-lg)}.message-content.emergency{border-left:4px solid var(--alert)}.message-content.caution{border-left:4px solid var(--warning)}.severity-label{display:inline-flex;align-items:center;gap:var(--sp-1);margin-bottom:var(--sp-2);color:var(--muted);font-size:var(--text-xs);font-weight:700;text-transform:uppercase;letter-spacing:.04em}.message-text{margin:0;font-size:var(--text-base);line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere}.sources{display:flex;flex-direction:column;gap:var(--sp-1);margin-top:var(--sp-3);padding-top:var(--sp-3);border-top:1px solid var(--line);font-size:var(--text-xs)}.sources strong{color:var(--muted)}.sources a{display:inline-flex;gap:var(--sp-1);width:max-content;max-width:100%;color: var(--field-label);font-weight:600;align-items:center}.message-meta{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--sp-3);margin-top:var(--sp-3)}.feedback{display:flex;align-items:center;gap:var(--sp-1);color:var(--muted);font-size:var(--text-xs)}.feedback button{display:flex;align-items:center;justify-content:center;width:2rem;height:2rem;padding:0;color:var(--muted);background:transparent;border:0;border-radius:var(--r-sm);cursor:pointer}.feedback button:hover,.feedback button.active{color: var(--field-label);background:var(--eyebrow-bg)}.feedback .down :global(svg){transform:rotate(180deg)}time,.user-time{color:var(--muted);font-size:var(--text-xs);white-space:nowrap}.user-time{display:block;margin-top:var(--sp-2);color:currentColor;opacity:.72;text-align:right}
        .typing{display:flex;gap:5px;margin:0;padding:var(--sp-1)}.typing>span:not(.sr-only){width:6px;height:6px;background:var(--primary-light);border-radius:50%;animation:pulse 1.2s infinite}.typing>span:nth-child(2){animation-delay:.15s}.typing>span:nth-child(3){animation-delay:.3s}@keyframes pulse{0%,70%,100%{opacity:.3;transform:translateY(0)}35%{opacity:1;transform:translateY(-3px)}}.send-error{display:flex;align-items:flex-start;gap:var(--sp-3);padding:var(--sp-4);color:var(--alert);background:var(--alert-bg);border-radius:var(--r-md)}.send-error>div{flex:1}.send-error strong,.send-error p{display:block;margin:0}.send-error p{margin-top:var(--sp-1);font-size:var(--text-base)}
        .suggestions{padding-top:var(--sp-2)}.suggestions h2{margin:0 0 var(--sp-2);color:var(--muted);font-size:var(--text-xs);font-weight:700}.suggestions>div{display:flex;flex-wrap:wrap;gap:var(--sp-2)}.suggestions button{display:inline-flex;align-items:center;gap:var(--sp-2);min-height:var(--touch-target);padding:var(--sp-2) var(--sp-3);color: var(--field-label);background:var(--card);border:1px solid var(--line);border-radius: var(--r-sm);font:inherit;font-size:var(--text-xs);font-weight:600;cursor:pointer;text-align:left;}.suggestions button:hover{background:var(--eyebrow-bg);border-color:var(--primary-light)}.suggestions button:focus-visible,.feedback button:focus-visible{outline:2px solid var(--border-focus);outline-offset:2px}
        .composer {
          display: grid; flex: 0 0 auto; padding: var(--sp-3) var(--sp-4) var(--sp-1);
          grid-template-areas: "field" "notice" "more"; grid-template-columns: minmax(0, 1fr);
          background: var(--card); border-top: 1px solid var(--line);
        }
        .disclaimer {
          grid-area: notice; display: flex; align-items: flex-start; gap: var(--sp-2); margin: var(--sp-2) 0 0;
          color: var(--text-secondary); font-size: var(--text-xs); line-height: 1.45;
        }
        .disclaimer :global(svg) { flex: 0 0 auto; color: var(--field-label); }
        .context-disclosure { grid-area: more; }
        .context-disclosure summary {
          align-content: center; width: fit-content; min-height: var(--touch-target);
          padding: 0 var(--sp-2); color: var(--field-label); font-size: var(--text-base); font-weight: 600; cursor: pointer;
          border-radius: var(--r-sm);
        }
        .context-disclosure summary:focus-visible, .conversation:focus-visible {
          outline: 2px solid var(--border-focus); outline-offset: -2px;
        }
        .pet-context { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); }
        .pet-context label {
          display: flex; flex-direction: column; gap: var(--sp-1); min-width: 0;
          color: var(--field-label); font-size: var(--text-xs); font-weight: 700;
        }
        select, .age-field {
          width: 100%; min-height: var(--touch-target); padding: var(--sp-2) var(--sp-3);
          color: var(--ink); background: var(--surface-2); border: 1px solid var(--field-border);
          border-radius: var(--r-sm); font: inherit; font-size: var(--text-base);
        }
        .age-field { display: flex; align-items: center; gap: var(--sp-2); }
        .age-field input {
          width: 100%; min-width: 0; color: var(--ink); background: transparent; border: 0; outline: 0; font: inherit;
        }
        .age-field small { color: var(--muted); font-size: var(--text-xs); font-weight: 400; white-space: nowrap; }
        select:focus-visible, .age-field:focus-within { outline: 2px solid var(--border-focus); outline-offset: 1px; }
        .context-hint { margin: var(--sp-2) 0; color: var(--muted); font-size: var(--text-xs); }
        .message-field {
          grid-area: field; display: flex; align-items: flex-end; gap: var(--sp-2); padding: var(--sp-2);
          background: var(--surface-2); border: 1px solid var(--field-border); border-radius: var(--r-lg);
        }
        .message-field:focus-within { outline: 2px solid var(--border-focus); outline-offset: 1px; }
        .message-field textarea {
          /* Grows with the question where the browser can do it. */
          field-sizing: content;
          flex: 1; min-width: 0; min-height: 2.75rem; max-height: 8rem; padding: var(--sp-2);
          color: var(--ink); background: transparent; border: 0; outline: 0; resize: vertical;
          font: inherit; font-size: var(--text-base); line-height: 1.5;
        }
        @supports (field-sizing: content) { .message-field textarea { resize: none; } }
        .message-field button {
          display: flex; align-items: center; justify-content: center; width: var(--touch-target); height: var(--touch-target);
          flex: 0 0 auto; color: var(--text-on-accent); background: var(--primary-dark);
          border: 0; border-radius: var(--r-sm); cursor: pointer;
        }
        .message-field button:hover:not(:disabled) { background: color-mix(in srgb,var(--primary-dark) 88%,#000); }
        .message-field button:disabled { opacity: .48; cursor: not-allowed; }
        :global(.spin) { animation: spin .8s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
        .input-footer {
          /* Shares the row of the closed pet details, which take only the left side. */
          grid-area: more; display: flex; align-items: center; justify-self: end; gap: var(--sp-3); height: var(--touch-target);
          color: var(--muted); font-size: var(--text-xs);
        }
        .input-footer p { margin: 0; }
        .input-footer span { white-space: nowrap; }
        /* As tall as its text at first, but the field always stays on the screen. */
        .assistant-page.embedded.starting { height: auto; max-height: max(22rem, var(--room)); }
        .starting .conversation { flex: 0 1 auto; }
        /* The question field fits above the fold here, so the examples are never cut. */
        @media (min-width: 701px) and (min-height: 660px) { .assistant-page.embedded.starting { max-height: none; } }
        /* A tall computer screen has room for more examples; the first three fit everywhere. */
        @media (max-width: 700px), (max-height: 799px) { .suggestions button:nth-child(n + 4) { display: none; } }
        @media (min-width: 701px) and (min-height: 800px) { .suggestions > div { display: grid; grid-template-columns: 1fr 1fr; } }
        /* The page title already says who answers, so the examples take the room of the greeting. */
        @media (max-width: 480px) and (max-height: 640px) { .starting .message { display: none; } .starting .suggestions { padding-top: 0; } .suggestions > div { gap: var(--sp-1); } .suggestions button { width: 100%; padding-block: var(--sp-1); line-height: 1.4; } }
        .assistant-page.embedded.context-open { height: auto; max-height: none; }
        .context-open .conversation { flex: 0 0 auto; max-height: 20rem; }
        /* A touch keyboard has no Shift + Enter. */
        @media (hover: none) and (pointer: coarse) { .input-footer p { display: none; } }
        .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
        @media (max-width: 700px), (orientation: landscape) and (max-height: 480px) {
          .assistant-page.embedded { --assistant-top: 188px; }
          .assistant-header { padding: var(--sp-3); }
          .header-icon, .disclaimer-extra { display: none; }
          .input-footer p { display: none; }
          .conversation { padding: var(--sp-3); }
          .message { max-width: 94%; }
          .composer { padding: var(--sp-2) var(--sp-3) 0; }
          .message-field { padding: var(--sp-1); }
          .message-field textarea { font-size: var(--text-lg); padding: var(--sp-1) var(--sp-2); }
          :global(.clear-button) { font-size: 0; }
          :global(.clear-button)::after { content: '×'; font-size: var(--text-xl); }
        }
        /* A phone on its side: the talk on the left, the field on the right. */
        @media (orientation: landscape) and (max-height: 480px) {
          .assistant-page.embedded, .assistant-page.embedded.starting, .assistant-page.embedded.context-open {
            display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); height: max(12rem, var(--room)); max-height: none;
          }
          .conversation, .context-open .conversation { max-height: none; }
          .composer { align-content: start; overflow-y: auto; border-top: 0; border-left: 1px solid var(--line); }
        }
        @media (max-width: 460px) {
          .message-content { padding: var(--sp-3); }
          .message-meta, .send-error { align-items: stretch; flex-direction: column; }
        }
        @media(prefers-reduced-motion:reduce){.typing>span:not(.sr-only),:global(.spin){animation:none}.message-field button{transition:none}}
      `}</style>
    </div>
  );
}
