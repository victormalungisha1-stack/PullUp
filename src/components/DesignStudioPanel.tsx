import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import type { BrandKitRecord, DesignSettings, FormConfig } from '../types/pullup.ts';
import { DEFAULT_DESIGN, THEME_PRESETS } from '../lib/templates.ts';
import { getContrastRatio } from '../lib/validation.ts';
import { ImageUploadField } from './ImageUploadField.tsx';

interface DesignStudioPanelProps {
  workspaceId: number;
  config: FormConfig;
  studioMode: 'easy' | 'advanced';
  brandKits: BrandKitRecord[];
  onChange: (next: FormConfig) => void;
  onSaveBrandKit: (name: string) => void;
}

const FONT_OPTIONS: DesignSettings['fontFamily'][] = [
  'Plus Jakarta Sans',
  'DM Sans',
  'Manrope',
  'Outfit',
  'Playfair Display',
  'Fraunces',
  'Lora',
];

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  defaultValue,
  onChange,
  showNumeric = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  defaultValue: number;
  onChange: (val: number) => void;
  showNumeric?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-600 dark:text-slate-300">{label}</span>
        <div className="flex items-center gap-1.5">
          {showNumeric ? (
            <input
              type="number"
              min={min}
              max={max}
              step={step}
              value={value}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (!Number.isNaN(n)) onChange(Math.min(max, Math.max(min, n)));
              }}
              className="w-16 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          ) : (
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {value}
              {unit}
            </span>
          )}
          {value !== defaultValue && (
            <button
              type="button"
              title="Reset to default"
              onClick={() => onChange(defaultValue)}
              className="p-0.5 text-slate-400 hover:text-blue-500"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full studio-slider bg-slate-200 dark:bg-slate-700"
      />
    </div>
  );
}

export function DesignStudioPanel({
  workspaceId,
  config,
  studioMode,
  brandKits,
  onChange,
  onSaveBrandKit,
}: DesignStudioPanelProps) {
  const d = config.design;

  const updateDesign = (patch: Partial<DesignSettings>) => {
    onChange({ ...config, design: { ...d, ...patch } });
  };

  const cardTextContrast = getContrastRatio(d.cardBackgroundColor, d.textColor);
  const submitBtnContrast = getContrastRatio(d.submitButtonColor, d.submitButtonTextColor);

  return (
    <div className="flex flex-col gap-6 text-sm">
      {/* Theme Presets */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Visual Themes
          </h3>
          <button
            type="button"
            onClick={() => {
              const name = `${d.organizationName || 'Custom'} Kit`;
              onSaveBrandKit(name);
            }}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Save as Brand Kit
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {THEME_PRESETS.map((preset) => {
            const active = d.themePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => updateDesign({ ...preset.patch, themePresetId: preset.id })}
                className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border text-left transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-500/10'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {preset.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {preset.description}
                  </p>
                </div>
                <div className="flex items-center -space-x-1 shrink-0">
                  {preset.swatch.map((hex, i) => (
                    <span
                      key={i}
                      className="w-4 h-4 rounded-full border border-white/60 dark:border-slate-900"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {brandKits.length > 0 && (
          <div className="pt-2">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
              Workspace Brand Kits
            </p>
            <div className="flex flex-wrap gap-1.5">
              {brandKits.map((kit) => (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() =>
                    updateDesign({
                      accentColor: kit.primaryColor,
                      secondaryColor: kit.secondaryColor,
                      backgroundColor: kit.backgroundColor,
                      fontFamily: kit.fontFamily,
                      logoUrl: kit.logoUrl,
                      backgroundType: kit.backgroundJson.backgroundType,
                      backgroundGradientFrom: kit.backgroundJson.backgroundGradientFrom,
                      backgroundGradientTo: kit.backgroundJson.backgroundGradientTo,
                      backgroundGradientAngle: kit.backgroundJson.backgroundGradientAngle,
                      backgroundImageUrl: kit.backgroundJson.backgroundImageUrl,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:border-blue-500"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: kit.primaryColor }}
                  />
                  {kit.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Branding */}
      <section className="flex flex-col gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Branding</h3>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">Organisation name</span>
          <input
            type="text"
            value={d.organizationName}
            onChange={(e) => updateDesign({ organizationName: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">Accent colour</span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={d.accentColor}
              onChange={(e) =>
                updateDesign({ accentColor: e.target.value, submitButtonColor: e.target.value })
              }
              className="w-9 h-8 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
            />
            <input
              type="text"
              value={d.accentColor}
              onChange={(e) => updateDesign({ accentColor: e.target.value })}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
            />
            <button
              type="button"
              title="Reset accent"
              onClick={() => updateDesign({ accentColor: DEFAULT_DESIGN.accentColor })}
              className="p-1 text-slate-400 hover:text-blue-500"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </label>
        <ImageUploadField
          workspaceId={workspaceId}
          label="Logo image (optional)"
          value={d.logoUrl}
          maxDimension={512}
          onChange={(url) => updateDesign({ logoUrl: url })}
        />
      </section>

      {/* Background */}
      <section className="flex flex-col gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Background</h3>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
          {(['solid', 'gradient', 'image'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => updateDesign({ backgroundType: t })}
              className={`py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                d.backgroundType === t
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {d.backgroundType === 'solid' && (
          <label className="flex items-center gap-2">
            <input
              type="color"
              value={d.backgroundColor}
              onChange={(e) => updateDesign({ backgroundColor: e.target.value })}
              className="w-9 h-8 rounded border border-slate-300 dark:border-slate-700"
            />
            <input
              type="text"
              value={d.backgroundColor}
              onChange={(e) => updateDesign({ backgroundColor: e.target.value })}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
            />
          </label>
        )}

        {d.backgroundType === 'gradient' && (
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={d.backgroundGradientFrom}
                  onChange={(e) => updateDesign({ backgroundGradientFrom: e.target.value })}
                  className="w-8 h-7 rounded border border-slate-300 dark:border-slate-700"
                />
                <span className="text-[11px] font-mono text-slate-500">{d.backgroundGradientFrom}</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={d.backgroundGradientTo}
                  onChange={(e) => updateDesign({ backgroundGradientTo: e.target.value })}
                  className="w-8 h-7 rounded border border-slate-300 dark:border-slate-700"
                />
                <span className="text-[11px] font-mono text-slate-500">{d.backgroundGradientTo}</span>
              </label>
            </div>
            {studioMode === 'advanced' && (
              <SliderRow
                label="Gradient angle"
                value={d.backgroundGradientAngle}
                min={0}
                max={360}
                unit="°"
                defaultValue={DEFAULT_DESIGN.backgroundGradientAngle}
                onChange={(v) => updateDesign({ backgroundGradientAngle: v })}
              />
            )}
          </div>
        )}

        {d.backgroundType === 'image' && (
          <div className="flex flex-col gap-3">
            <ImageUploadField
              workspaceId={workspaceId}
              label="Background image"
              value={d.backgroundImageUrl}
              maxDimension={1800}
              onChange={(url) => updateDesign({ backgroundImageUrl: url })}
            />
            <div className="flex flex-col gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">Image position</span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
                {(['top', 'center', 'bottom'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => updateDesign({ backgroundPosition: pos })}
                    className={`py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                      d.backgroundPosition === pos
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>
            <SliderRow
              label="Background blur"
              value={d.backgroundBlur}
              min={0}
              max={30}
              unit=" px"
              defaultValue={DEFAULT_DESIGN.backgroundBlur}
              onChange={(v) => updateDesign({ backgroundBlur: v })}
            />
          </div>
        )}

        <SliderRow
          label="Overlay darkness"
          value={d.overlayDarkness}
          min={0}
          max={80}
          unit="%"
          defaultValue={DEFAULT_DESIGN.overlayDarkness}
          onChange={(v) => updateDesign({ overlayDarkness: v })}
        />
      </section>

      {/* Form Card Controls */}
      <section className="flex flex-col gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Form Card</h3>

        <SliderRow
          label="Corner radius"
          value={d.cardRadius}
          min={0}
          max={40}
          unit=" px"
          showNumeric={studioMode === 'advanced'}
          defaultValue={DEFAULT_DESIGN.cardRadius}
          onChange={(v) => updateDesign({ cardRadius: v })}
        />
        <SliderRow
          label="Card padding"
          value={d.cardPadding}
          min={8}
          max={48}
          unit=" px"
          defaultValue={DEFAULT_DESIGN.cardPadding}
          onChange={(v) => updateDesign({ cardPadding: v })}
        />
        <SliderRow
          label="Card opacity"
          value={d.cardOpacity}
          min={40}
          max={100}
          unit="%"
          defaultValue={DEFAULT_DESIGN.cardOpacity}
          onChange={(v) => updateDesign({ cardOpacity: v })}
        />
        <SliderRow
          label="Shadow intensity"
          value={d.cardShadowIntensity}
          min={0}
          max={100}
          unit="%"
          defaultValue={DEFAULT_DESIGN.cardShadowIntensity}
          onChange={(v) => updateDesign({ cardShadowIntensity: v })}
        />

        <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 pt-1">
          <span>Frosted glass effect</span>
          <input
            type="checkbox"
            checked={d.cardGlassEffect}
            onChange={(e) => updateDesign({ cardGlassEffect: e.target.checked })}
            className="rounded accent-blue-600"
          />
        </label>

        {studioMode === 'advanced' && (
          <div className="flex flex-col gap-3 pt-2">
            <SliderRow
              label="Card max width"
              value={d.cardMaxWidth}
              min={460}
              max={920}
              step={10}
              unit=" px"
              defaultValue={DEFAULT_DESIGN.cardMaxWidth}
              onChange={(v) => updateDesign({ cardMaxWidth: v })}
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-500">Card fill</span>
                <input
                  type="color"
                  value={d.cardBackgroundColor}
                  onChange={(e) => updateDesign({ cardBackgroundColor: e.target.value })}
                  className="w-full h-8 rounded border border-slate-300 dark:border-slate-700"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-500">Border colour</span>
                <input
                  type="color"
                  value={d.cardBorderColor}
                  onChange={(e) => updateDesign({ cardBorderColor: e.target.value })}
                  className="w-full h-8 rounded border border-slate-300 dark:border-slate-700"
                />
              </label>
            </div>
          </div>
        )}

        {cardTextContrast < 4.5 && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            Card text contrast is {cardTextContrast.toFixed(1)}:1 (recommended ≥ 4.5:1).
          </p>
        )}
      </section>

      {/* Typography */}
      <section className="flex flex-col gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Typography</h3>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">Font family</span>
          <select
            value={d.fontFamily}
            onChange={(e) =>
              updateDesign({ fontFamily: e.target.value as DesignSettings['fontFamily'] })
            }
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            {FONT_OPTIONS.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </select>
        </label>

        <SliderRow
          label="Heading size"
          value={d.headingSize}
          min={18}
          max={48}
          unit=" px"
          showNumeric={studioMode === 'advanced'}
          defaultValue={DEFAULT_DESIGN.headingSize}
          onChange={(v) => updateDesign({ headingSize: v })}
        />
        <SliderRow
          label="Body size"
          value={d.bodySize}
          min={14}
          max={24}
          unit=" px"
          showNumeric={studioMode === 'advanced'}
          defaultValue={DEFAULT_DESIGN.bodySize}
          onChange={(v) => updateDesign({ bodySize: v })}
        />

        {studioMode === 'advanced' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-500">Heading text</span>
                <input
                  type="color"
                  value={d.textColor}
                  onChange={(e) => updateDesign({ textColor: e.target.value })}
                  className="w-full h-8 rounded border border-slate-300 dark:border-slate-700"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-500">Alignment</span>
                <select
                  value={d.textAlign}
                  onChange={(e) => updateDesign({ textAlign: e.target.value as 'left' | 'center' })}
                  className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs h-8"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                </select>
              </label>
            </div>
            <SliderRow
              label="Line height"
              value={d.lineHeight}
              min={1.2}
              max={1.9}
              step={0.05}
              defaultValue={DEFAULT_DESIGN.lineHeight}
              onChange={(v) => updateDesign({ lineHeight: v })}
            />
          </>
        )}
      </section>

      {/* Inputs & Submit Button */}
      <section className="flex flex-col gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Inputs & Submit Button
        </h3>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
          {(['rounded', 'square', 'pill'] as const).map((shape) => (
            <button
              key={shape}
              type="button"
              onClick={() => updateDesign({ inputShape: shape })}
              className={`py-1.5 rounded-md text-xs font-medium capitalize ${
                d.inputShape === shape
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              {shape}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">Submit button text</span>
          <input
            type="text"
            value={d.submitButtonText}
            onChange={(e) => updateDesign({ submitButtonText: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
        </label>
        {studioMode === 'advanced' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-slate-500">Button fill</span>
              <input
                type="color"
                value={d.submitButtonColor}
                onChange={(e) => updateDesign({ submitButtonColor: e.target.value })}
                className="w-full h-8 rounded border border-slate-300 dark:border-slate-700"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-slate-500">Button text</span>
              <input
                type="color"
                value={d.submitButtonTextColor}
                onChange={(e) => updateDesign({ submitButtonTextColor: e.target.value })}
                className="w-full h-8 rounded border border-slate-300 dark:border-slate-700"
              />
            </label>
          </div>
        )}
        {submitBtnContrast < 4.5 && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            Submit button contrast is {submitBtnContrast.toFixed(1)}:1.
          </p>
        )}
      </section>

      {/* Motion */}
      <section className="flex flex-col gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Motion</h3>
        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
          {(['none', 'fade', 'slide', 'scale'] as const).map((anim) => (
            <button
              key={anim}
              type="button"
              onClick={() => updateDesign({ animationStyle: anim })}
              className={`py-1.5 rounded-md text-[11px] font-medium capitalize ${
                d.animationStyle === anim
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              {anim}
            </button>
          ))}
        </div>
        <SliderRow
          label="Animation duration"
          value={d.animationDuration}
          min={0}
          max={1000}
          step={20}
          unit=" ms"
          defaultValue={DEFAULT_DESIGN.animationDuration}
          onChange={(v) => updateDesign({ animationDuration: v })}
        />
        <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
          <span>Completion confetti</span>
          <input
            type="checkbox"
            checked={d.completionConfetti}
            onChange={(e) => updateDesign({ completionConfetti: e.target.checked })}
            className="rounded accent-blue-600"
          />
        </label>
        <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
          <span>Subtle ambient accent glow</span>
          <input
            type="checkbox"
            checked={d.floatingAccent}
            onChange={(e) => updateDesign({ floatingAccent: e.target.checked })}
            className="rounded accent-blue-600"
          />
        </label>
      </section>
    </div>
  );
}
