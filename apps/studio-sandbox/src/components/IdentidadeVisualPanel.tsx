'use client';

import { useState } from 'react';
import { AlertTriangle, RotateCcw, Save } from 'lucide-react';
import { SlotGrid } from '@agendamento/booking-core/ui';
import {
  DEFAULT_LIGHT_THEME,
  buildDesignTokens,
  checkContrast,
  resolveThemeConfig,
  type ThemeMode,
} from '../lib/theme';
import { useTheme } from './ThemeProvider';

interface IdentidadeVisualPanelProps {
  initialPrimaryColor?: string | null;
  initialSecondaryColor?: string | null;
  initialThemeMode?: ThemeMode;
  companyName?: string;
  onSave: (values: {
    primaryColor: string;
    secondaryColor: string;
    themeMode: ThemeMode;
  }) => Promise<void>;
  saving?: boolean;
}

const PREVIEW_SLOTS = [
  { startsAtUtc: '2026-12-23T12:00:00Z', label: '09:00', status: 'available' as const },
  { startsAtUtc: '2026-12-23T12:30:00Z', label: '09:30', status: 'available' as const },
  { startsAtUtc: '2026-12-23T13:00:00Z', label: '10:00', status: 'booked' as const },
  { startsAtUtc: '2026-12-23T13:30:00Z', label: '10:30', status: 'blocked' as const },
];

export function IdentidadeVisualPanel({
  initialPrimaryColor,
  initialSecondaryColor,
  initialThemeMode = 'light',
  companyName = 'Minha Empresa',
  onSave,
  saving = false,
}: IdentidadeVisualPanelProps) {
  const { setTheme } = useTheme();
  const [primaryColor, setPrimaryColor] = useState(
    initialPrimaryColor || DEFAULT_LIGHT_THEME.primaryColor,
  );
  const [secondaryColor, setSecondaryColor] = useState(
    initialSecondaryColor || DEFAULT_LIGHT_THEME.secondaryColor,
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialThemeMode);
  const [selectedSlot, setSelectedSlot] = useState<string>('2026-12-23T12:00:00Z');

  const previewConfig = resolveThemeConfig({
    companyName,
    primaryColor,
    secondaryColor,
    themeMode,
  });
  const tokens = buildDesignTokens(previewConfig);

  const primaryContrast = checkContrast(tokens['primary-foreground'], tokens.primary);
  const secondaryContrast = checkContrast(tokens['secondary-foreground'], tokens.secondary);
  const hasContrastWarning = !primaryContrast.aaNormal || !secondaryContrast.aaNormal;

  function applyLive(nextPrimary: string, nextSecondary: string, nextMode: ThemeMode) {
    setTheme(
      resolveThemeConfig({
        companyName,
        primaryColor: nextPrimary,
        secondaryColor: nextSecondary,
        themeMode: nextMode,
      }),
    );
  }

  function handleRestoreDefault() {
    const defPrimary = DEFAULT_LIGHT_THEME.primaryColor;
    const defSecondary = DEFAULT_LIGHT_THEME.secondaryColor;
    const defMode: ThemeMode = 'light';
    setPrimaryColor(defPrimary);
    setSecondaryColor(defSecondary);
    setThemeMode(defMode);
    applyLive(defPrimary, defSecondary, defMode);
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium text-neutral-700">Cor primária</span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={primaryColor}
              onChange={(e) => {
                setPrimaryColor(e.target.value);
                applyLive(e.target.value, secondaryColor, themeMode);
              }}
              className="h-9 w-12 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
            />
            <input
              type="text"
              value={primaryColor}
              onChange={(e) => {
                setPrimaryColor(e.target.value);
                applyLive(e.target.value, secondaryColor, themeMode);
              }}
              className="w-full rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-mono"
            />
          </div>
        </label>

        <label className="block space-y-1.5 text-sm">
          <span className="font-medium text-neutral-700">Cor secundária</span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={secondaryColor}
              onChange={(e) => {
                setSecondaryColor(e.target.value);
                applyLive(primaryColor, e.target.value, themeMode);
              }}
              className="h-9 w-12 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
            />
            <input
              type="text"
              value={secondaryColor}
              onChange={(e) => {
                setSecondaryColor(e.target.value);
                applyLive(primaryColor, e.target.value, themeMode);
              }}
              className="w-full rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-mono"
            />
          </div>
        </label>

        <label className="block space-y-1.5 text-sm">
          <span className="font-medium text-neutral-700">Modo do tema</span>
          <select
            value={themeMode}
            onChange={(e) => {
              const nextMode = e.target.value === 'dark' ? 'dark' : 'light';
              setThemeMode(nextMode);
              applyLive(primaryColor, secondaryColor, nextMode);
            }}
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
          >
            <option value="light">Claro (Light)</option>
            <option value="dark">Escuro (Dark)</option>
          </select>
        </label>
      </div>

      {hasContrastWarning && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Aviso de legibilidade (WCAG AA):</strong>{' '}
            {!primaryContrast.aaNormal &&
              `Cor primária com contraste ${primaryContrast.ratio}:1 (recomendado ≥ 4.5:1). `}
            {!secondaryContrast.aaNormal &&
              `Cor secundária com contraste ${secondaryContrast.ratio}:1 (recomendado ≥ 4.5:1).`}
          </div>
        </div>
      )}

      <div
        className="rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: tokens.surface,
          color: tokens['surface-foreground'],
          borderColor: tokens.border,
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider" style={{ color: tokens['muted-foreground'] }}>
              Prévia em tempo real
            </p>
            <h3 className="text-base font-semibold">{companyName}</h3>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg px-3 py-1.5 text-sm font-medium"
              style={{
                backgroundColor: tokens.primary,
                color: tokens['primary-foreground'],
              }}
            >
              Botão Primário
            </button>
            <button
              type="button"
              className="rounded-lg px-3 py-1.5 text-sm font-medium"
              style={{
                backgroundColor: tokens.secondary,
                color: tokens['secondary-foreground'],
              }}
            >
              Secundário
            </button>
          </div>
        </div>

        <SlotGrid
          slots={PREVIEW_SLOTS}
          selected={selectedSlot}
          onSelect={(s) => setSelectedSlot(s.startsAtUtc)}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleRestoreDefault}
          className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
        >
          <RotateCcw className="h-4 w-4" />
          Restaurar tema padrão
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => onSave({ primaryColor, secondaryColor, themeMode })}
          className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar Identidade Visual'}
        </button>
      </div>
    </div>
  );
}
