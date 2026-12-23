import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";

/**
 * A code strip that types `code` out at a steady speed and scrolls so the
 * current line stays visible. Generic look, no product name.
 */
export type CodeTheme = {
  bg: string;
  text: string;
  lineNo: string;
  keyword: string;
  fn: string;
  number: string;
  string: string;
  comment: string;
  cursor: string;
};

export const NIGHT_CODE: CodeTheme = {
  bg: "#0b0f17",
  text: "#e6edf3",
  lineNo: "#3d4a5c",
  keyword: "#ff7aa8",
  fn: "#c3a6ff",
  number: "#79c0ff",
  string: "#ffcf7a",
  comment: "#5b6b80",
  cursor: "#ff7aa8",
};

export type CodePanelProps = {
  code: string;
  width: number;
  height: number;
  fontFamily: string;
  fontSize?: number;
  lineHeight?: number;
  /** seconds when typing starts and characters per second */
  start?: number;
  cps?: number;
  startLine?: number;
  theme?: CodeTheme;
  padding?: number;
};

const KEYWORDS = new Set(
  "def return for in if else elif while import from as with and or not None True False lambda yield class pass break continue".split(" "),
);

type Tok = { text: string; kind: keyof CodeTheme };

/** Small Python-ish tokenizer; enough for believable colours. */
export const tokenize = (line: string): Tok[] => {
  const out: Tok[] = [];
  const re = /(#.*$)|("[^"]*"?|'[^']*'?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)|(\s+)|(.)/g;
  let m: RegExpExecArray | null;
  let prevDef = false;
  while ((m = re.exec(line))) {
    const [s, com, str, num, word] = m;
    if (com) out.push({ text: s, kind: "comment" });
    else if (str) out.push({ text: s, kind: "string" });
    else if (num) out.push({ text: s, kind: "number" });
    else if (word) {
      const next = line[re.lastIndex];
      if (KEYWORDS.has(word)) out.push({ text: s, kind: "keyword" });
      else if (prevDef || next === "(") out.push({ text: s, kind: "fn" });
      else out.push({ text: s, kind: "text" });
      prevDef = word === "def";
      continue;
    } else out.push({ text: s, kind: "text" });
    if (!/^\s+$/.test(s)) prevDef = false;
  }
  return out;
};

export const typedChars = (t: number, start: number, cps: number) =>
  Math.max(0, Math.floor((t - start) * cps));

export const CodePanel: React.FC<CodePanelProps> = ({
  code,
  width,
  height,
  fontFamily,
  fontSize = 26,
  lineHeight = 1.5,
  start = 0,
  cps = 45,
  startLine = 1,
  theme = NIGHT_CODE,
  padding = 28,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const shown = code.slice(0, typedChars(t, start, cps));
  const lines = shown.split("\n");
  const lh = fontSize * lineHeight;
  const visible = Math.max(1, Math.floor((height - padding * 2) / lh));
  const first = Math.max(0, lines.length - visible);
  const cursorOn = Math.floor(t * 2.5) % 2 === 0 || shown.length < code.length;
  const gutter = String(startLine + code.split("\n").length).length;

  return (
    <div
      style={{
        width,
        height,
        background: theme.bg,
        boxSizing: "border-box",
        padding: `${padding}px ${padding}px`,
        fontFamily,
        fontSize,
        lineHeight: `${lh}px`,
        color: theme.text,
        overflow: "hidden",
        whiteSpace: "pre",
      }}
    >
      {lines.slice(first).map((ln, k) => {
        const idx = first + k;
        const isLast = idx === lines.length - 1;
        return (
          <div key={idx} style={{ display: "flex" }}>
            <span style={{ color: theme.lineNo, width: `${gutter + 1.5}ch`, flexShrink: 0 }}>
              {String(startLine + idx).padStart(gutter, " ")}
            </span>
            <span>
              {tokenize(ln).map((tk, n) => (
                <span key={n} style={{ color: theme[tk.kind] }}>
                  {tk.text}
                </span>
              ))}
              {isLast && cursorOn ? (
                <span
                  style={{
                    display: "inline-block",
                    width: "0.6em",
                    height: fontSize * 1.05,
                    background: theme.cursor,
                    verticalAlign: "middle",
                    marginLeft: 2,
                  }}
                />
              ) : null}
            </span>
          </div>
        );
      })}
    </div>
  );
};
