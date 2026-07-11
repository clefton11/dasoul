"use client";

import { motion } from "framer-motion";

interface Props {
  years: number[];
  active: number | null;
  onSelect: (year: number | null) => void;
}

export function TimelineNav({ years, active, onSelect }: Props) {
  if (years.length === 0) return null;

  return (
    <motion.aside
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 1.1, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none fixed left-4 top-1/2 z-20 hidden -translate-y-1/2 md:block"
      aria-label="Timeline"
    >
      <div className="pointer-events-auto flex flex-col items-start gap-6 py-8">
        <span className="text-[9px] font-light uppercase tracking-editorial text-ink-faint">
          Era
        </span>
        <button
          onClick={() => onSelect(null)}
          className={`group flex items-center gap-3 text-[10px] font-light uppercase tracking-editorial transition-colors duration-500 ${
            active === null ? "text-gilt-bright" : "text-ink-faint hover:text-ink"
          }`}
        >
          <span
            className={`h-[1px] transition-all duration-500 ease-silk ${
              active === null ? "w-10 bg-gilt" : "w-4 bg-ink-faint"
            }`}
          />
          All
        </button>
        {years.map((y) => {
          const on = active === y;
          return (
            <button
              key={y}
              onClick={() => onSelect(y)}
              className={`group flex items-center gap-3 text-[10px] font-light uppercase tracking-editorial transition-colors duration-500 ${
                on ? "text-gilt-bright" : "text-ink-faint hover:text-ink"
              }`}
            >
              <span
                className={`h-[1px] transition-all duration-500 ease-silk ${
                  on ? "w-10 bg-gilt" : "w-4 bg-ink-faint group-hover:w-6"
                }`}
              />
              {y}
            </button>
          );
        })}
      </div>
    </motion.aside>
  );
}
