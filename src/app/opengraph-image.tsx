import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "DA'SOUL — Core memories";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OGImage() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#0F172A",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: 80,
          position: "relative",
          fontFamily: "Georgia, serif"
        }}
      >
        {/* Ambient glow orbs */}
        <div
          style={{
            position: "absolute",
            left: 80,
            top: 80,
            width: 420,
            height: 420,
            borderRadius: "50%",
            background: "#F59E0B",
            opacity: 0.28,
            filter: "blur(90px)"
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 100,
            top: 180,
            width: 380,
            height: 380,
            borderRadius: "50%",
            background: "#C084FC",
            opacity: 0.24,
            filter: "blur(90px)"
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 480,
            bottom: 60,
            width: 320,
            height: 320,
            borderRadius: "50%",
            background: "#60A5FA",
            opacity: 0.2,
            filter: "blur(90px)"
          }}
        />

        {/* Eyebrow */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 20,
            marginBottom: 36
          }}
        >
          <div style={{ width: 64, height: 2, background: "#F59E0B" }} />
          <div
            style={{
              fontSize: 26,
              color: "#94A3B8",
              letterSpacing: 6,
              textTransform: "uppercase",
              fontFamily: "system-ui, sans-serif"
            }}
          >
            Core memories
          </div>
        </div>

        {/* Wordmark */}
        <div
          style={{
            fontSize: 176,
            color: "#F1F5F9",
            fontStyle: "italic",
            lineHeight: 1,
            letterSpacing: -3
          }}
        >
          DA&apos;SOUL
        </div>

        {/* Subhead */}
        <div
          style={{
            fontSize: 32,
            color: "#F1F5F9",
            opacity: 0.7,
            marginTop: 40,
            textAlign: "center",
            fontStyle: "italic"
          }}
        >
          The moments we lived, saved together.
        </div>
      </div>
    ),
    { ...size }
  );
}
