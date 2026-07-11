"use client";

export function SkeletonGrid() {
  const heights = [420, 320, 500, 380, 460, 300, 440, 360, 520, 340, 400, 480];
  return (
    <div className="masonry">
      {heights.map((h, i) => (
        <div
          key={i}
          style={{ height: h }}
          className="shimmer rounded-[2px] bg-canvas-soft/60"
        />
      ))}
    </div>
  );
}
