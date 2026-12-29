import { useEffect, useMemo, useState } from 'react';
import { Language, UI_TEXT } from '../i18n/translations';
import { COLOR_PALETTES } from '../utils/labels';

interface ColorPalettePickerProps {
  lang: Language;
  value: string | null | undefined;
  onChange: (hex: string) => void;
}

const DEFAULT_HEX = '#3F5A36';

function normalizeHex(input: unknown): string {
  if (typeof input !== 'string') return DEFAULT_HEX;
  const trimmed = input.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9A-Fa-f]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return DEFAULT_HEX;
}

export function ColorPalettePicker({
  lang,
  value,
  onChange,
}: ColorPalettePickerProps) {
  const t = UI_TEXT[lang].colorPicker;
  const normalizedHex = normalizeHex(value);
  const normalizedLower = normalizedHex.toLowerCase();

  const matchedPaletteId = useMemo(() => {
    const match = COLOR_PALETTES.find((p) =>
      p.colors.some((c) => c.toLowerCase() === normalizedLower)
    );
    return match?.id ?? COLOR_PALETTES[0].id;
  }, [normalizedLower]);

  const [selectedPaletteId, setSelectedPaletteId] =
    useState<string>(matchedPaletteId);

  useEffect(() => {
    const currentPalette = COLOR_PALETTES.find(
      (p) => p.id === selectedPaletteId
    );
    const belongsToCurrent = currentPalette?.colors.some(
      (c) => c.toLowerCase() === normalizedLower
    );
    if (!belongsToCurrent && matchedPaletteId !== selectedPaletteId) {
      setSelectedPaletteId(matchedPaletteId);
    }
  }, [matchedPaletteId, normalizedLower, selectedPaletteId]);

  const activePalette =
    COLOR_PALETTES.find((p) => p.id === selectedPaletteId) ?? COLOR_PALETTES[0];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-[#625F53] dark:text-[#A1A5B0]">
          {t.palette}
        </span>
        <select
          aria-label={t.palette}
          value={selectedPaletteId}
          onChange={(e) => {
            const nextId = e.target.value;
            setSelectedPaletteId(nextId);
            const nextPalette = COLOR_PALETTES.find((p) => p.id === nextId);
            if (
              nextPalette &&
              !nextPalette.colors.some(
                (c) => c.toLowerCase() === normalizedLower
              )
            ) {
              onChange(nextPalette.colors[0]);
            }
          }}
          className="h-8 px-2.5 text-xs bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-lg text-[#1F211B] dark:text-[#F1F2F4] cursor-pointer"
        >
          {COLOR_PALETTES.map((p) => (
            <option key={p.id} value={p.id}>
              {lang === 'en' ? p.labelEn : p.labelPt}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-1.5 text-xs text-[#625F53] dark:text-[#A1A5B0] cursor-pointer ml-auto">
          <span>{t.custom}</span>
          <input
            type="color"
            value={normalizedHex}
            onChange={(e) => onChange(normalizeHex(e.target.value))}
            className="h-7 w-8 rounded-md border border-[#DFD6C5] dark:border-[#323540] bg-transparent cursor-pointer p-0.5"
          />
          <span className="font-mono text-[11px] uppercase text-[#1F211B] dark:text-[#F1F2F4]">
            {normalizedHex}
          </span>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {activePalette.colors.map((c) => {
          const isActive = c.toLowerCase() === normalizedLower;
          return (
            <button
              key={c}
              type="button"
              onClick={() => onChange(c.toUpperCase())}
              aria-label={`${lang === 'en' ? 'Select color' : 'Selecionar cor'} ${c}`}
              title={c.toUpperCase()}
              className={`h-6 w-6 rounded-full transition-transform cursor-pointer ${
                isActive
                  ? 'ring-2 ring-offset-2 ring-[#3F5A36] dark:ring-[#93C5FD] ring-offset-[#FAF6EE] dark:ring-offset-[#16171B] scale-110'
                  : 'hover:scale-105'
              }`}
              style={{ backgroundColor: c }}
            />
          );
        })}
      </div>
    </div>
  );
}
