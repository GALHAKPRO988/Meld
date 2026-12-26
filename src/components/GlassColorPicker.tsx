import { t } from "@/lib/i18n";
import { GEM_COLORS } from "@/lib/db";
import { cn } from "@/lib/utils";
import { useEffect, useId, useState } from "react";
export const HEX_COLOR = /^#[\da-fA-F]{6}$/;
export const DEFAULT_COLOR = GEM_COLORS[0]?.value ?? "#10b981";
export const LEGACY_COLOR_HEX = {
  "oklch(0.72 0.15 40)": "#ff7058",
  "oklch(0.8 0.14 75)": "#f59e0b",
  "oklch(0.78 0.14 75)": "#f59e0b",
  "oklch(0.72 0.14 155)": "#10b981",
  "oklch(0.7 0.11 240)": "#3b82f6",
  "oklch(0.68 0.15 300)": "#d946ef",
  "oklch(0.7 0.16 350)": "#ec4899",
  "oklch(0.65 0.02 150)": "#94a3b8",
  "oklch(0.65 0.01 150)": "#94a3b8",
};
export function initialHex(color) {
  return HEX_COLOR.test(color) ? color.toLowerCase() : (LEGACY_COLOR_HEX[color] ?? DEFAULT_COLOR);
}
export function hexToHsv(hex) {
  const red = parseInt(hex.slice(1, 3), 16) / 255;
  const green = parseInt(hex.slice(3, 5), 16) / 255;
  const blue = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(red, green, blue);
  const delta = max - Math.min(red, green, blue);
  let hue = 0;
  if (delta)
    if (max === red) hue = 60 * (((green - blue) / delta) % 6);
    else if (max === green) hue = 60 * ((blue - red) / delta + 2);
    else hue = 60 * ((red - green) / delta + 4);
  return {
    hue: (hue + 360) % 360,
    saturation: max === 0 ? 0 : delta / max,
    value: max,
  };
}
export function hsvToHex({ hue, saturation, value }) {
  const chroma = value * saturation;
  const second = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const offset = value - chroma;
  return `#${(hue < 60
    ? [chroma, second, 0]
    : hue < 120
      ? [second, chroma, 0]
      : hue < 180
        ? [0, chroma, second]
        : hue < 240
          ? [0, second, chroma]
          : hue < 300
            ? [second, 0, chroma]
            : [chroma, 0, second]
  )
    .map((channel) =>
      Math.round((channel + offset) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
export function GlassColorPicker({ value, onChange, className }: any) {
  const [hexValue, setHexValue] = useState(() => initialHex(value));
  const [hsv, setHsv] = useState(() => hexToHsv(initialHex(value)));
  const [customPickerOpen, setCustomPickerOpen] = useState(false);
  const inputId = useId();
  const validHex = HEX_COLOR.test(hexValue);
  const previewColor = HEX_COLOR.test(value) ? value : hexValue;
  useEffect(() => {
    const nextHex = initialHex(value);
    setHexValue(nextHex);
    setHsv(hexToHsv(nextHex));
  }, [value]);
  const applyHsv = (next) => {
    const nextHex = hsvToHex(next);
    setHsv(next);
    setHexValue(nextHex);
    onChange(nextHex);
  };
  const setSaturationAndValue = (clientX, clientY, rect) => {
    if (rect.width <= 0 || rect.height <= 0) return;
    applyHsv({
      ...hsv,
      saturation: clamp((clientX - rect.left) / rect.width, 0, 1),
      value: 1 - clamp((clientY - rect.top) / rect.height, 0, 1),
    });
  };
  const setHueFromPointer = (clientX, rect) => {
    if (rect.width <= 0) return;
    applyHsv({
      ...hsv,
      hue: clamp((clientX - rect.left) / rect.width, 0, 1) * 360,
    });
  };
  return (
    <div className={cn("space-y-3", className)}>
      <p className="text-xs font-medium text-muted-foreground">{t("Meld colors")}</p>
      <div className="grid grid-cols-5 gap-2">
        {GEM_COLORS.map((gem) => (
          <button
            key={gem.value}
            type="button"
            title={gem.name}
            aria-label={t("Color {0}", gem.name)}
            aria-pressed={HEX_COLOR.test(value) && value.toLowerCase() === gem.value}
            onClick={() => {
              setHexValue(gem.value);
              onChange(gem.value);
            }}
            className={cn(
              "grid aspect-square place-items-center rounded-xl border border-border/60 p-1 transition-transform hover:scale-105",
              HEX_COLOR.test(value) &&
                value.toLowerCase() === gem.value &&
                "ring-2 ring-primary ring-offset-2 ring-offset-background",
            )}
            style={{
              backgroundColor: gem.value,
            }}
          >
            <span className="sr-only">{gem.name}</span>
          </button>
        ))}
      </div>
      <div>
        <label
          htmlFor={inputId}
          className="mb-1 block text-[11px] font-medium text-muted-foreground"
        >
          {t("Hex color")}
        </label>
        <div className="flex min-w-0 items-center rounded-xl bg-muted px-3 focus-within:ring-2 focus-within:ring-ring">
          <span className="text-sm text-muted-foreground">#</span>
          <input
            id={inputId}
            value={hexValue.replace(/^#/, "")}
            onChange={(event) => {
              const next = `#${event.target.value.replace(/[^0-9a-f]/gi, "").slice(0, 6)}`;
              setHexValue(next);
              if (HEX_COLOR.test(next)) {
                const normalized = next.toLowerCase();
                setHsv(hexToHsv(normalized));
                onChange(normalized);
              }
            }}
            aria-label={t("Hex color code")}
            maxLength={6}
            spellCheck={false}
            className="h-10 min-w-0 flex-1 bg-transparent font-mono text-sm uppercase outline-none"
          />
          {!validHex && <span className="text-xs text-destructive">{t("Invalid hex")}</span>}
          <button
            type="button"
            onClick={() => setCustomPickerOpen((open) => !open)}
            aria-label={t("Choose a custom color")}
            title={t("Choose a custom color")}
            aria-expanded={customPickerOpen}
            className="h-6 w-6 shrink-0 rounded-full border border-border/60 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{
              backgroundColor: previewColor,
              boxShadow: `0 0 12px ${previewColor}66`,
            }}
          />
        </div>
      </div>
      {customPickerOpen && (
        <div className="glass glass-strong glass-refract space-y-3 rounded-2xl p-3">
          <div
            role="slider"
            tabIndex={0}
            aria-label={t("Saturation and lightness")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(hsv.saturation * 100)}
            aria-valuetext={t(
              "Saturation {0}%, lightness {1}%",
              Math.round(hsv.saturation * 100),
              Math.round(hsv.value * 100),
            )}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setSaturationAndValue(
                event.clientX,
                event.clientY,
                event.currentTarget.getBoundingClientRect(),
              );
            }}
            onPointerMove={(event) => {
              if (event.buttons !== 1) return;
              setSaturationAndValue(
                event.clientX,
                event.clientY,
                event.currentTarget.getBoundingClientRect(),
              );
            }}
            onKeyDown={(event) => {
              const step = event.shiftKey ? 0.1 : 0.02;
              const next = {
                ...hsv,
              };
              if (event.key === "ArrowLeft") next.saturation = clamp(hsv.saturation - step, 0, 1);
              else if (event.key === "ArrowRight")
                next.saturation = clamp(hsv.saturation + step, 0, 1);
              else if (event.key === "ArrowDown") next.value = clamp(hsv.value - step, 0, 1);
              else if (event.key === "ArrowUp") next.value = clamp(hsv.value + step, 0, 1);
              else return;
              event.preventDefault();
              applyHsv(next);
            }}
            className="relative h-40 touch-none cursor-crosshair overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{
              backgroundColor: `hsl(${hsv.hue} 100% 50%)`,
              backgroundImage:
                "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute h-4 w-4 rounded-full border-2 border-white shadow-[0_1px_4px_#000]"
              style={{
                left: `${hsv.saturation * 100}%`,
                top: `${(1 - hsv.value) * 100}%`,
                transform: "translate(-50%, -50%)",
              }}
            />
          </div>
          <div
            role="slider"
            tabIndex={0}
            aria-label={t("Hue")}
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(hsv.hue)}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setHueFromPointer(event.clientX, event.currentTarget.getBoundingClientRect());
            }}
            onPointerMove={(event) => {
              if (event.buttons !== 1) return;
              setHueFromPointer(event.clientX, event.currentTarget.getBoundingClientRect());
            }}
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              const step = event.shiftKey ? 10 : 1;
              const direction = event.key === "ArrowRight" ? 1 : -1;
              applyHsv({
                ...hsv,
                hue: (hsv.hue + direction * step + 360) % 360,
              });
            }}
            className="h-4 touch-none cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{
              background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
            }}
          >
            <span
              aria-hidden="true"
              className="relative top-[-2px] block h-5 w-3 rounded-full border-2 border-white bg-transparent shadow"
              style={{
                left: `calc(${(hsv.hue / 360) * 100}% - 6px)`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
