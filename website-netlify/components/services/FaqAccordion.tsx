"use client";

import { useState } from "react";
import { Plus, Minus } from "lucide-react";

/**
 * Keyboard-accessible FAQ accordion (multiple open allowed). Mounted as a
 * client component because of the open/close state, but renders zero items
 * if the SSR data has no faqs (so the parent server component can decide
 * whether to even mount this section).
 */
export default function FaqAccordion({ items }: { items: { id: number; question: string; answer: string }[] }) {
  const [openSet, setOpenSet] = useState<Set<number>>(new Set());

  if (!items || items.length === 0) return null;
  const toggle = (id: number) => {
    setOpenSet((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  return (
    <div className="divide-y divide-ink-100 rounded-2xl bg-white shadow-card" data-testid="faq-accordion">
      {items.map((f) => {
        const open = openSet.has(f.id);
        return (
          <div key={f.id}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={`faq-panel-${f.id}`}
              id={`faq-trigger-${f.id}`}
              onClick={() => toggle(f.id)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-ink-50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-gold"
            >
              <span className="text-[15px] font-bold text-navy">{f.question}</span>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition ${open ? "bg-navy text-white" : "bg-ink-50 text-navy"}`}>
                {open ? <Minus size={14} /> : <Plus size={14} />}
              </span>
            </button>
            <div
              id={`faq-panel-${f.id}`}
              role="region"
              aria-labelledby={`faq-trigger-${f.id}`}
              hidden={!open}
              className="px-5 pb-5 text-[14px] leading-7 text-ink-600"
            >
              {f.answer}
            </div>
          </div>
        );
      })}
    </div>
  );
}
