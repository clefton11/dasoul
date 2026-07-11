"use client";

import { Toaster } from "react-hot-toast";

export function ToastHost() {
  return (
    <Toaster
      position="bottom-center"
      gutter={12}
      toastOptions={{
        duration: 5000,
        style: {
          background: "rgba(15, 23, 42, 0.94)",
          backdropFilter: "blur(12px)",
          color: "#F1F5F9",
          border: "1px solid rgba(245, 158, 11, 0.35)",
          borderRadius: "2px",
          padding: "14px 20px",
          fontFamily: "var(--font-sans)",
          fontSize: "13px",
          fontWeight: 400,
          letterSpacing: "0.02em",
          maxWidth: "520px",
          boxShadow: "0 30px 80px -20px rgba(0, 0, 0, 0.6)"
        },
        success: {
          iconTheme: {
            primary: "#FBBF24",
            secondary: "#0F172A"
          }
        },
        error: {
          iconTheme: {
            primary: "#F87171",
            secondary: "#0F172A"
          }
        }
      }}
    />
  );
}
