'use client';

/** Three short steps under an empty list, so a first visitor sees what a listing leads to. */
export default function HowItWorks({ title, steps }: { title: string; steps: readonly { title: string; text: string }[] }) {
  return (
    <section className="how" aria-label={title}>
      <h2>{title}</h2>
      <ol>
        {steps.map(step => <li key={step.title}><strong>{step.title}</strong><span>{step.text}</span></li>)}
      </ol>
      <style jsx>{`
        .how { margin-top: var(--sp-6); }
        h2 { margin: 0 0 var(--sp-4); color: var(--text-primary); font-family: var(--font-display); font-size: var(--text-xl); }
        ol { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-4); margin: 0; padding: 0; list-style: none; counter-reset: step; }
        li {
          display: grid; grid-template-columns: 32px minmax(0, 1fr); column-gap: var(--sp-3); align-content: start;
          padding: var(--sp-4); background: var(--card); border: 1px solid var(--line); border-radius: var(--r-md); counter-increment: step;
        }
        li::before {
          content: counter(step); grid-row: span 2; display: grid; place-items: center; width: 32px; height: 32px;
          color: var(--field-label); background: var(--eyebrow-bg); border-radius: 50%; font-weight: 700;
        }
        strong { color: var(--text-primary); font-size: var(--text-lg); font-weight: 600; line-height: 32px; }
        span { grid-column: 2; color: var(--text-secondary); font-size: var(--text-base); line-height: 1.5; }
        @media (max-width: 760px) {
          .how { margin-top: var(--sp-5); }
          ol { grid-template-columns: minmax(0, 1fr); gap: var(--sp-2); }
        }
      `}</style>
    </section>
  );
}
