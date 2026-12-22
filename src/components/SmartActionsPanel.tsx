import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  EyeOff,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  FormConfig,
  SmartAction,
  SmartActionIcon,
  SmartActionPlacement,
  SmartActionPreset,
  SmartActionStyle,
} from '../types/pullup.ts';
import { getContrastRatio, validateSmartActionUrl } from '../lib/validation.ts';
import { SmartActionIconGlyph } from './FormRenderer.tsx';

interface SmartActionsPanelProps {
  config: FormConfig;
  studioMode: 'easy' | 'advanced';
  onChange: (next: FormConfig) => void;
  onJumpPreviewScreen: (screen: SmartActionPlacement) => void;
}

const PRESETS: Array<{
  id: SmartActionPreset;
  label: string;
  defaultText: string;
  placeholder: string;
  icon: SmartActionIcon;
  bg: string;
  fg: string;
}> = [
  {
    id: 'whatsapp',
    label: 'WhatsApp Group',
    defaultText: 'Join our WhatsApp Group',
    placeholder: 'https://chat.whatsapp.com/...',
    icon: 'whatsapp',
    bg: '#15803D',
    fg: '#FFFFFF',
  },
  {
    id: 'telegram',
    label: 'Telegram Community',
    defaultText: 'Join Telegram Channel',
    placeholder: 'https://t.me/...',
    icon: 'telegram',
    bg: '#0284C7',
    fg: '#FFFFFF',
  },
  {
    id: 'website',
    label: 'Website',
    defaultText: 'Visit our Website',
    placeholder: 'https://your-organisation.org',
    icon: 'globe',
    bg: '#0F172A',
    fg: '#FFFFFF',
  },
  {
    id: 'event_info',
    label: 'Event Details',
    defaultText: 'View Event Information',
    placeholder: 'https://example.org/event-info',
    icon: 'calendar',
    bg: '#1E3A8A',
    fg: '#FFFFFF',
  },
  {
    id: 'payment',
    label: 'Payment Page',
    defaultText: 'Complete Payment',
    placeholder: 'https://pay.example.org/...',
    icon: 'credit-card',
    bg: '#0F766E',
    fg: '#FFFFFF',
  },
  {
    id: 'download',
    label: 'Downloadable Guide',
    defaultText: 'Download Programme (PDF)',
    placeholder: 'https://example.org/programme.pdf',
    icon: 'download',
    bg: '#334155',
    fg: '#FFFFFF',
  },
];

const PLACEMENT_TILES: Array<{
  id: SmartActionPlacement;
  title: string;
  desc: string;
}> = [
  { id: 'welcome', title: 'Welcome screen', desc: 'Before starting' },
  { id: 'registration', title: 'During registration', desc: 'While filling form' },
  { id: 'confirmation', title: 'Confirmation screen', desc: 'After response is saved' },
];

const ICON_OPTIONS: SmartActionIcon[] = [
  'whatsapp',
  'telegram',
  'external-link',
  'globe',
  'download',
  'calendar',
  'credit-card',
  'users',
  'file-text',
  'phone',
  'mail',
  'heart',
  'none',
];

export function SmartActionsPanel({
  config,
  studioMode,
  onChange,
  onJumpPreviewScreen,
}: SmartActionsPanelProps) {
  const actions = config.smartActions || [];
  const [selectedId, setSelectedId] = useState<string | null>(actions[0]?.id ?? null);
  const selected = actions.find((a) => a.id === selectedId) ?? null;

  const updateActions = (nextActions: SmartAction[]) => {
    onChange({
      ...config,
      smartActions: nextActions.map((a, i) => ({ ...a, order: i })),
    });
  };

  const addFromPreset = (presetId: SmartActionPreset) => {
    const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[2];
    const id = `act_${Date.now().toString(36)}`;
    const newAction: SmartAction = {
      id,
      internalName: preset.label,
      label: preset.defaultText,
      destination: '',
      preset: preset.id,
      placements: preset.id === 'whatsapp' || preset.id === 'telegram' ? ['confirmation'] : ['welcome'],
      registrationPages: 'all',
      registrationPosition: 'bottom',
      icon: preset.icon,
      style: 'filled',
      backgroundColor: preset.bg,
      textColor: preset.fg,
      fontSize: 14,
      fontWeight: '600',
      borderRadius: 10,
      paddingX: 20,
      paddingY: 11,
      fullWidth: true,
      alignment: 'center',
      hoverEffect: 'lift',
      openInNewTab: true,
      enabled: true,
      analyticsEnabled: true,
      order: actions.length,
      helperNote: preset.id === 'whatsapp' ? 'Opens WhatsApp so respondents can choose to join.' : undefined,
    };
    updateActions([...actions, newAction]);
    setSelectedId(id);
    if (newAction.placements[0]) onJumpPreviewScreen(newAction.placements[0]);
  };

  const updateSelected = (patch: Partial<SmartAction>) => {
    if (!selected) return;
    updateActions(actions.map((a) => (a.id === selected.id ? { ...a, ...patch } : a)));
  };

  const togglePlacement = (placement: SmartActionPlacement) => {
    if (!selected) return;
    const exists = selected.placements.includes(placement);
    const nextPlacements = exists
      ? selected.placements.filter((p) => p !== placement)
      : [...selected.placements, placement];
    updateSelected({ placements: nextPlacements });
    if (!exists) onJumpPreviewScreen(placement);
  };

  const duplicateAction = (id: string) => {
    const src = actions.find((a) => a.id === id);
    if (!src) return;
    const copyId = `act_${Date.now().toString(36)}`;
    const copy: SmartAction = {
      ...structuredClone(src),
      id: copyId,
      internalName: `${src.internalName} (Copy)`,
      order: actions.length,
    };
    updateActions([...actions, copy]);
    setSelectedId(copyId);
  };

  const removeAction = (id: string) => {
    const next = actions.filter((a) => a.id !== id);
    updateActions(next);
    if (selectedId === id) setSelectedId(next[0]?.id ?? null);
  };

  const moveAction = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= actions.length) return;
    const next = [...actions];
    [next[index], next[target]] = [next[target], next[index]];
    updateActions(next);
  };

  const pageCount = Math.max(
    1,
    config.fields.reduce((max, f) => Math.max(max, f.pageIndex || 0), 0) + 1,
  );

  const urlCheck = selected ? validateSmartActionUrl(selected.destination) : null;
  const contrastRatio = selected
    ? getContrastRatio(selected.backgroundColor, selected.textColor)
    : 21;

  return (
    <div className="flex flex-col gap-5 text-sm">
      {/* Form-level Hide All switch */}
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">Smart Actions</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Independent buttons placed on any combination of screens.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange({ ...config, hideAllSmartActions: !config.hideAllSmartActions })}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
            config.hideAllSmartActions
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <EyeOff className="w-3.5 h-3.5" />
          {config.hideAllSmartActions ? 'All hidden' : 'Hide all'}
        </button>
      </div>

      {/* Quick Presets */}
      <div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
          Add a button preset
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => addFromPreset(preset.id)}
              className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-blue-500/60 text-left text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <SmartActionIconGlyph icon={preset.icon} className="w-3.5 h-3.5 shrink-0 opacity-80" />
              <span className="truncate">{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Action List */}
      {actions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No Smart Actions yet. Choose a preset above to link respondents to a WhatsApp group, Telegram channel, website, or programme PDF.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Configured buttons ({actions.length})
          </p>
          {actions.map((action, idx) => {
            const active = action.id === selected?.id;
            const valid = validateSmartActionUrl(action.destination).valid;
            return (
              <div
                key={action.id}
                onClick={() => setSelectedId(action.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSelectedId(action.id);
                }}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-500/10'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {action.internalName || action.label}
                    </span>
                    {!action.enabled && (
                      <span className="text-[11px] text-slate-400">Disabled</span>
                    )}
                    {action.enabled && action.placements.length > 0 && !valid && (
                      <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {action.placements.length === 0
                      ? 'Hidden (None selected)'
                      : action.placements
                          .map((p) =>
                            p === 'welcome'
                              ? 'Welcome'
                              : p === 'registration'
                                ? 'Registration'
                                : 'Confirmation',
                          )
                          .join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={idx === 0}
                    onClick={() => moveAction(idx, -1)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={idx === actions.length - 1}
                    onClick={() => moveAction(idx, 1)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Button Editor */}
      {selected && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Button Settings
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => updateSelected({ enabled: !selected.enabled })}
                className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {selected.enabled ? 'Disable' : 'Enable'}
              </button>
              <button
                type="button"
                aria-label="Duplicate button"
                onClick={() => duplicateAction(selected.id)}
                className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Delete button"
                onClick={() => removeAction(selected.id)}
                className="p-1.5 rounded text-slate-400 hover:text-red-500"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {studioMode === 'advanced' && (
            <label className="flex flex-col gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Internal name (private to workspace)
              </span>
              <input
                type="text"
                value={selected.internalName}
                onChange={(e) => updateSelected({ internalName: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs"
              />
            </label>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">Visible button label</span>
            <input
              type="text"
              value={selected.label}
              onChange={(e) => updateSelected({ label: e.target.value })}
              placeholder="e.g., Join our WhatsApp Group"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">Destination URL</span>
            <input
              type="url"
              value={selected.destination}
              onChange={(e) => updateSelected({ destination: e.target.value })}
              placeholder={
                PRESETS.find((p) => p.id === selected.preset)?.placeholder ||
                'https://example.org'
              }
              className={`px-3 py-2 rounded-lg border bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs font-mono ${
                selected.destination && urlCheck && !urlCheck.valid
                  ? 'border-red-500'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
            {selected.destination && urlCheck && !urlCheck.valid ? (
              <span className="text-[11px] text-red-500">{urlCheck.error}</span>
            ) : urlCheck?.valid ? (
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                Valid {urlCheck.detectedType} link · opens safely {selected.openInNewTab ? 'in new tab' : 'in same tab'}
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                Paste a full https:// link (unsafe schemes like javascript: are blocked).
              </span>
            )}
          </label>

          {/* SCREEN PLACEMENT MULTI-SELECT TILES */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Where should this button appear?
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => updateSelected({ placements: ['welcome', 'registration', 'confirmation'] })}
                  className="text-blue-600 dark:text-blue-400 hover:underline"
                >
                  All three
                </button>
                <span className="text-slate-400">·</span>
                <button
                  type="button"
                  onClick={() => updateSelected({ placements: [] })}
                  className="text-slate-500 dark:text-slate-400 hover:underline"
                >
                  None
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              {PLACEMENT_TILES.map((tile) => {
                const checked = selected.placements.includes(tile.id);
                return (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => togglePlacement(tile.id)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-lg border text-left transition-colors ${
                      checked
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/15'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {tile.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{tile.desc}</p>
                    </div>
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Advanced placement: exact page & position during registration */}
          {studioMode === 'advanced' && selected.placements.includes('registration') && (
            <div className="p-3 rounded-lg bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Position during registration
                </span>
                <div className="flex items-center gap-1 p-0.5 rounded bg-slate-200 dark:bg-slate-800">
                  {(['top', 'bottom'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => updateSelected({ registrationPosition: pos })}
                      className={`px-2 py-1 text-[11px] rounded capitalize ${
                        (selected.registrationPosition ?? 'bottom') === pos
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
              {config.behavior.layoutMode === 'multistep' && pageCount > 1 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] text-slate-500">Show on steps:</span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateSelected({ registrationPages: 'all' })}
                      className={`px-2 py-1 text-[11px] rounded border ${
                        selected.registrationPages === 'all' || !selected.registrationPages
                          ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                          : 'border-slate-300 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      All steps
                    </button>
                    {Array.from({ length: pageCount }, (_, pIdx) => {
                      const activeArr = Array.isArray(selected.registrationPages)
                        ? selected.registrationPages
                        : [];
                      const isSel = activeArr.includes(pIdx);
                      return (
                        <button
                          key={pIdx}
                          type="button"
                          onClick={() => {
                            const next = isSel
                              ? activeArr.filter((x) => x !== pIdx)
                              : [...activeArr, pIdx];
                            updateSelected({ registrationPages: next.length ? next : 'all' });
                          }}
                          className={`px-2 py-1 text-[11px] rounded border ${
                            isSel
                              ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                              : 'border-slate-300 dark:border-slate-700 text-slate-500'
                          }`}
                        >
                          Step {pIdx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Style & Appearance */}
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">Style</span>
              <select
                value={selected.style}
                onChange={(e) => updateSelected({ style: e.target.value as SmartActionStyle })}
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="filled">Filled</option>
                <option value="outline">Outline</option>
                <option value="text">Text link</option>
                <option value="theme">Match theme</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">Icon</span>
              <select
                value={selected.icon}
                onChange={(e) => updateSelected({ icon: e.target.value as SmartActionIcon })}
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                {ICON_OPTIONS.map((ic) => (
                  <option key={ic} value={ic}>
                    {ic}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">Button colour</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={selected.backgroundColor}
                  onChange={(e) => updateSelected({ backgroundColor: e.target.value })}
                  className="w-8 h-8 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <input
                  type="text"
                  value={selected.backgroundColor}
                  onChange={(e) => updateSelected({ backgroundColor: e.target.value })}
                  className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">Text colour</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={selected.textColor}
                  onChange={(e) => updateSelected({ textColor: e.target.value })}
                  className="w-8 h-8 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <input
                  type="text"
                  value={selected.textColor}
                  onChange={(e) => updateSelected({ textColor: e.target.value })}
                  className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
            </label>
          </div>

          {selected.style === 'filled' && contrastRatio < 4.5 && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              Low contrast ({contrastRatio.toFixed(1)}:1). Aim for at least 4.5:1.
            </p>
          )}

          {studioMode === 'advanced' && (
            <div className="flex flex-col gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-slate-500">Corner radius ({selected.borderRadius}px)</span>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={selected.borderRadius}
                    onChange={(e) => updateSelected({ borderRadius: Number(e.target.value) })}
                    className="studio-slider bg-slate-300 dark:bg-slate-700"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-slate-500">Font size ({selected.fontSize}px)</span>
                  <input
                    type="range"
                    min={12}
                    max={20}
                    value={selected.fontSize}
                    onChange={(e) => updateSelected({ fontSize: Number(e.target.value) })}
                    className="studio-slider bg-slate-300 dark:bg-slate-700"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-slate-500">Alignment</span>
                  <select
                    value={selected.alignment}
                    onChange={(e) => updateSelected({ alignment: e.target.value as 'left' | 'center' | 'right' })}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-slate-500">Hover effect</span>
                  <select
                    value={selected.hoverEffect}
                    onChange={(e) =>
                      updateSelected({ hoverEffect: e.target.value as SmartAction['hoverEffect'] })
                    }
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="none">None</option>
                    <option value="lift">Subtle lift</option>
                    <option value="scale">Gentle scale</option>
                    <option value="glow">Brightness shift</option>
                  </select>
                </label>
              </div>
              <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Full-width button</span>
                <input
                  type="checkbox"
                  checked={selected.fullWidth}
                  onChange={(e) => updateSelected({ fullWidth: e.target.checked })}
                  className="rounded accent-blue-600"
                />
              </label>
            </div>
          )}

          {/* Open behaviour & Privacy-minimized click analytics */}
          <div className="flex flex-col gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
            <label className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Open link in new tab (recommended)</span>
              <input
                type="checkbox"
                checked={selected.openInNewTab}
                onChange={(e) => updateSelected({ openInNewTab: e.target.checked })}
                className="rounded accent-blue-600"
              />
            </label>
            <label className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Track aggregate click count</span>
              <input
                type="checkbox"
                checked={selected.analyticsEnabled}
                onChange={(e) => updateSelected({ analyticsEnabled: e.target.checked })}
                className="rounded accent-blue-600"
              />
            </label>
            <p className="text-[11px] text-slate-400">
              Click tracking counts only button taps per screen with no personal identifiers.
            </p>
          </div>
        </div>
      )}

      {actions.length > 0 && !selected && (
        <button
          type="button"
          onClick={() => addFromPreset('website')}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
        >
          <Plus className="w-3.5 h-3.5" /> Add another button
        </button>
      )}
    </div>
  );
}
