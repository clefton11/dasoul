"use client";

import Link from "next/link";
import { motion } from "framer-motion";

export function Header({ onSubmit }: { onSubmit: () => void }) {
  return (
    <motion.header
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-30 border-b border-canvas-hairline/60 bg-canvas/70 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-[1600px] items-center justify-between px-8 py-6 md:px-16 md:py-8">
        <Link href="/" className="group flex items-center gap-4">
          <span className="h-[1px] w-8 bg-gilt/60 transition-all duration-500 ease-silk group-hover:w-14 group-hover:bg-gilt-bright" />
          <span className="serif-display text-xl md:text-2xl">
            DA&apos;SOUL
          </span>
        </Link>

        <nav className="flex items-center gap-8 md:gap-12">
          <span className="hidden text-[10px] font-medium uppercase tracking-editorial text-ink-muted md:inline">
            Core memories
          </span>
          <button
            onClick={onSubmit}
            className="group relative overflow-hidden border border-ink/20 px-6 py-2.5 text-[10px] font-light uppercase tracking-editorial text-ink transition-colors duration-500 hover:border-gilt hover:text-gilt-bright md:px-8 md:py-3 md:text-[11px]"
          >
            <span className="relative z-10">Submit a Memory</span>
            <span className="absolute inset-0 -translate-x-full bg-gilt/10 transition-transform duration-700 ease-silk group-hover:translate-x-0" />
          </button>
        </nav>
      </div>
    </motion.header>
  );
}
