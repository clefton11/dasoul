"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function AdminPortalPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const check = async () => {
      try {
        const supabase = supabaseBrowser();
        const { data } = await supabase.auth.getSession();
        if (data.session) router.replace("/admin-portal/dashboard");
      } finally {
        setChecking(false);
      }
    };
    check();
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const supabase = supabaseBrowser();
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      if (error) throw error;
      toast.success("Welcome, curator.");
      router.replace("/admin-portal/dashboard");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Sign-in failed.";
      toast.error(message);
      setBusy(false);
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-[1px] w-16 animate-breathe bg-gilt" />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-6">
      {/* Ambient celebratory glow — layered gradient orbs */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[70vh] w-[70vh] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gilt/[0.08] blur-3xl" />
        <div className="absolute left-1/4 top-1/3 h-[45vh] w-[45vh] rounded-full bg-fuchsia-500/[0.07] blur-3xl" />
        <div className="absolute right-1/4 bottom-1/4 h-[45vh] w-[45vh] rounded-full bg-blue-500/[0.06] blur-3xl" />
      </div>

      <motion.form
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
        onSubmit={submit}
        className="relative w-full max-w-md border border-canvas-hairline bg-canvas-soft/70 p-10 backdrop-blur-xl md:p-14"
      >
        <p className="text-[10px] font-light uppercase tracking-editorial text-gilt-deep">
          Curator Portal
        </p>
        <h1 className="serif-display mt-4 text-4xl leading-tight md:text-5xl">
          Welcome back.
        </h1>
        <p className="mt-4 text-sm font-light leading-relaxed text-ink-muted">
          Sign in to review new memories and tend the gallery.
        </p>

        <div className="mt-10 space-y-8">
          <div>
            <label className="text-[10px] font-light uppercase tracking-editorial text-ink-faint">
              Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2 w-full border-b border-canvas-hairline bg-transparent pb-2 font-light text-ink focus:border-gilt focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-light uppercase tracking-editorial text-ink-faint">
              Passphrase
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 w-full border-b border-canvas-hairline bg-transparent pb-2 font-light text-ink focus:border-gilt focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="group relative mt-12 w-full overflow-hidden border border-gilt/40 py-3 text-[10px] font-light uppercase tracking-editorial text-gilt-bright transition-all duration-500 hover:border-gilt disabled:opacity-30"
        >
          <span className="relative z-10">
            {busy ? "Signing in…" : "Sign In"}
          </span>
          <span className="absolute inset-0 -translate-x-full bg-gilt/10 transition-transform duration-700 ease-silk group-hover:translate-x-0" />
        </button>

        <div className="mx-auto mt-10 h-[1px] w-10 bg-gilt/40" />
        <p className="mt-6 text-center text-[10px] font-light uppercase tracking-editorial text-ink-faint">
          Signed in with love.
        </p>
      </motion.form>
    </div>
  );
}
