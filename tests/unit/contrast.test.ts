import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");
const THEMES = ["light", "dark"] as const;

function token(name: string, theme: (typeof THEMES)[number]) {
  const match = new RegExp(`--color-${name}: light-dark\\((#\\w{6}), (#\\w{6})\\)`).exec(css);
  if (!match) throw new Error(`Color token ${name} is missing`);
  return theme === "light" ? match[1] : match[2];
}

// Relative luminance and contrast as defined by WCAG 2.
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: string, second: string) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const TEXT = [
  ["ink", "page"],
  ["ink", "surface"],
  ["ink", "sunken"],
  ["ink", "accent-soft"],
  ["ink-muted", "page"],
  ["ink-muted", "surface"],
  ["ink-muted", "sunken"],
  ["accent", "page"],
  ["accent", "surface"],
  ["on-accent", "accent"],
  ["on-accent", "accent-hover"],
  ["warn", "surface"],
  ["warn", "sunken"],
  ["danger", "page"],
  ["danger", "surface"],
  ["page", "danger"],
];

const GRAPHICS = [
  ["control-line", "page"],
  ["control-line", "surface"],
  ["focus", "page"],
  ["focus", "surface"],
];

describe.each(THEMES)("%s theme", (theme) => {
  test.each(TEXT)("text %s on %s", (text, background) => {
    expect(contrast(token(text, theme), token(background, theme))).toBeGreaterThanOrEqual(4.5);
  });

  test.each(GRAPHICS)("%s on %s", (line, background) => {
    expect(contrast(token(line, theme), token(background, theme))).toBeGreaterThanOrEqual(3);
  });
});
