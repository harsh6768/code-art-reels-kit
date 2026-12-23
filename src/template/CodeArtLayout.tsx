import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

/**
 * The frame every code-art Reel shares: art on top, an optional status block
 * and tab bar, a code strip at the bottom. The split is a setting, so the
 * same layout does 50/50 (eyes style) or 75/25 (letter style).
 */
export type CodeArtLayoutProps = {
  art: React.ReactNode;
  code: React.ReactNode;
  /** share of the height given to the art, e.g. 0.5 or 0.72 */
  split: number;
  status?: string[];
  fileName?: string;
  runningLabel?: string;
  fontFamily: string;
  bg?: string;
  /** optional window chrome (three dots) around the whole frame */
  chrome?: boolean;
  /** fade in / out at the ends, in seconds (0 = none, good for loops) */
  fadeIn?: number;
  fadeOut?: number;
  overlay?: React.ReactNode;
};

export const STATUS_H = 120;
export const TAB_H = 56;

export const CodeArtLayout: React.FC<CodeArtLayoutProps> = ({
  art,
  code,
  split,
  status,
  fileName,
  runningLabel = "running · 30 fps",
  fontFamily,
  bg = "#05070b",
  chrome = false,
  fadeIn = 0,
  fadeOut = 0,
  overlay,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames, height } = useVideoConfig();
  const t = frame / fps;
  const total = durationInFrames / fps;
  let opacity = 1;
  if (fadeIn > 0) opacity *= interpolate(t, [0, fadeIn], [0, 1], { extrapolateRight: "clamp" });
  if (fadeOut > 0) opacity *= interpolate(t, [total - fadeOut, total], [1, 0], { extrapolateLeft: "clamp" });
  const artH = Math.round(height * split);

  return (
    <AbsoluteFill style={{ background: bg, fontFamily }}>
      <AbsoluteFill style={{ opacity }}>
        {chrome ? (
          <div style={{ position: "absolute", top: 26, left: 32, display: "flex", gap: 14, zIndex: 3 }}>
            {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
              <div key={c} style={{ width: 20, height: 20, borderRadius: 10, background: c }} />
            ))}
          </div>
        ) : null}
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: artH }}>{art}</div>
        {overlay ? <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: artH }}>{overlay}</div> : null}
        <div style={{ position: "absolute", top: artH, left: 0, right: 0, bottom: 0, display: "flex", flexDirection: "column" }}>
          {status ? (
            <div style={{ height: STATUS_H, padding: "10px 40px", color: "#7d8796", fontSize: 26, lineHeight: "34px", whiteSpace: "pre" }}>
              {status.map((s, k) => (
                <div key={k}>{s}</div>
              ))}
            </div>
          ) : null}
          {fileName ? (
            <div
              style={{
                height: TAB_H,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 40px",
                borderTop: "1px solid #1a2130",
                background: "#0d121c",
                color: "#a9b4c4",
                fontSize: 24,
              }}
            >
              <span>
                <span style={{ color: "#79c0ff" }}>py</span>  {fileName}
              </span>
              <span>
                <span style={{ color: "#3fdc7e" }}>●</span> {runningLabel}
              </span>
            </div>
          ) : null}
          <div style={{ flex: 1, overflow: "hidden" }}>{code}</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
