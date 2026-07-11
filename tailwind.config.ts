import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Deep midnight indigo canvas — rich, alive, never dead-black
        canvas: {
          DEFAULT: "#0F172A",
          soft: "#141C33",
          raised: "#1E293B",
          hairline: "#2E3A55"
        },
        // Crisp near-white ink for high legibility
        ink: {
          DEFAULT: "#F1F5F9",
          muted: "#94A3B8",
          faint: "#64748B"
        },
        // Warm celebratory amber accent
        // (extra electric-blue / fuchsia accents use Tailwind's built-in
        //  blue-* and fuchsia-* utilities directly)
        gilt: {
          DEFAULT: "#F59E0B",
          bright: "#FBBF24",
          deep: "#D97706"
        }
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Cormorant Garamond", "Georgia", "serif"],
        sans: ["var(--font-sans)", "Inter", "system-ui", "sans-serif"]
      },
      letterSpacing: {
        editorial: "0.24em"
      },
      transitionTimingFunction: {
        silk: "cubic-bezier(0.22, 1, 0.36, 1)"
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-1000px 0" },
          "100%": { backgroundPosition: "1000px 0" }
        },
        breathe: {
          "0%, 100%": { opacity: "0.35" },
          "50%": { opacity: "0.7" }
        }
      },
      animation: {
        shimmer: "shimmer 2.2s linear infinite",
        breathe: "breathe 4s ease-in-out infinite"
      }
    }
  },
  plugins: []
};

export default config;
