import React, { useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Copy,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ConditionalRule,
  FormConfig,
  FormField,
  LogicAction,
  LogicOperator,
} from '../types/pullup.ts';
import { FIELD_CATALOG_MAP } from '../lib/fieldCatalog.ts';
import { detectLogicCycles } from '../lib/validation.ts';
import { ImageUploadField } from './ImageUploadField.tsx';

export function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
        checked ? 'bg-slate-900 dark:bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}

function AccordionSection({
  title,
  defaultOpen = true,
  forceOpen,
  badge,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  badge?: string | number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = forceOpen ? true : open;
  return (
    <div className="border-b border-slate-100 dark:border-slate-800/80">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{title}</span>
          {badge !== undefined && badge !== 0 && (
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 tabular-nums">
              {badge}
            </span>
          )}
        </div>
        {isOpen ? (
          <ChevronDown className="w-4 h-4 text-slate-400" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400" />
        )}
      </button>
      {isOpen && <div className="px-4 pb-4 flex flex-col gap-3.5">{children}</div>}
    </div>
  );
}

interface FieldInspectorProps {
  workspaceId: number;
  config: FormConfig;
  field: FormField;
  pageCount: number;
  pageTitles: string[];
  focusSection?: 'basic' | 'logic';
  onChange: (next: FormConfig) => void;
  onDuplicate: (field: FormField) => void;
  onDelete: (id: string) => void;
  onJumpPage: (pageIdx: number) => void;
  onClose: () => void;
}

export function FieldInspector({
  workspaceId,
  config,
  field,
  pageCount,
  pageTitles,
  focusSection = 'basic',
  onChange,
  onDuplicate,
  onDelete,
  onJumpPage,
  onClose,
}: FieldInspectorProps) {
  const meta = FIELD_CATALOG_MAP.get(field.type);
  const Icon = meta?.icon;
  const isMultiStep = config.behavior.layoutMode === 'multistep';

  const updateField = (patch: Partial<FormField>) => {
    onChange({
      ...config,
      fields: config.fields.map((f) => (f.id === field.id ? { ...f, ...patch } : f)),
    });
  };

  const fieldRules = config.logicRules.filter(
    (r) => r.sourceFieldId === field.id || r.targetFieldId === field.id,
  );
  const logicErrors = detectLogicCycles(config.logicRules || []);

  const addRuleForField = () => {
    const other = config.fields.find((f) => f.id !== field.id) || field;
    const newRule: ConditionalRule = {
      id: `rule_${Date.now().toString(36)}`,
      sourceFieldId: field.id,
      operator: 'equals',
      value: '',
      action: 'show',
      targetFieldId: other.id,
    };
    onChange({ ...config, logicRules: [...config.logicRules, newRule] });
  };

  const updateRule = (id: string, patch: Partial<ConditionalRule>) => {
    onChange({
      ...config,
      logicRules: config.logicRules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const deleteRule = (id: string) => {
    onChange({ ...config, logicRules: config.logicRules.filter((r) => r.id !== id) });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Top Header */}
      <div className="h-12 px-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close field inspector"
          className="p-1 -ml-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
            {meta?.label || field.type}
          </span>
          {Icon && meta && (
            <span className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${meta.badgeBg}`}>
              <Icon className={`w-3.5 h-3.5 ${meta.badgeText}`} />
            </span>
          )}
        </div>
      </div>

      {/* Scrollable Accordions */}
      <div className="flex-1 overflow-y-auto studio-scroll">
        <AccordionSection title="Basic" defaultOpen={focusSection !== 'logic'}>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">Label</span>
            <p className="text-[11px] text-slate-400 mb-1">
              Click text on the page to edit directly, or update below.
            </p>
            <input
              type="text"
              value={field.label}
              onChange={(e) => updateField({ label: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              Caption
            </span>
            <input
              type="text"
              value={field.description || ''}
              placeholder="Optional help text"
              onChange={(e) => updateField({ description: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </label>

          {['short_text', 'long_text', 'email', 'phone', 'location', 'dropdown', 'number'].includes(
            field.type,
          ) && (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Placeholder
              </span>
              <input
                type="text"
                value={field.placeholder || ''}
                onChange={(e) => updateField({ placeholder: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </label>
          )}

          {(field.type === 'slider' || field.type === 'number') && (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Minimum
                </span>
                <input
                  type="number"
                  value={field.validation?.min ?? 0}
                  onChange={(e) =>
                    updateField({
                      validation: {
                        ...field.validation,
                        min: e.target.value === '' ? undefined : Number(e.target.value),
                      },
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Maximum
                </span>
                <input
                  type="number"
                  value={field.validation?.max ?? (field.type === 'slider' ? 100 : '')}
                  onChange={(e) =>
                    updateField({
                      validation: {
                        ...field.validation,
                        max: e.target.value === '' ? undefined : Number(e.target.value),
                      },
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                />
              </label>
            </div>
          )}

          {field.options && (
            <div className="flex flex-col gap-2 pt-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Options
              </span>
              {field.options.map((opt, oi) => (
                <div key={opt.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={opt.label}
                      onChange={(e) => {
                        const nextOpts = field.options!.map((o, i) =>
                          i === oi ? { ...o, label: e.target.value, value: e.target.value } : o,
                        );
                        updateField({ options: nextOpts });
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      aria-label="Remove option"
                      onClick={() => {
                        const nextOpts = field.options!.filter((_, i) => i !== oi);
                        updateField({ options: nextOpts });
                      }}
                      className="p-1 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {field.type === 'image_choice' && (
                    <ImageUploadField
                      workspaceId={workspaceId}
                      label={`Option ${oi + 1} image`}
                      value={opt.imageUrl || ''}
                      compact
                      maxDimension={900}
                      onChange={(url) => {
                        const nextOpts = field.options!.map((o, i) =>
                          i === oi ? { ...o, imageUrl: url } : o,
                        );
                        updateField({ options: nextOpts });
                      }}
                    />
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  const nextOpts = [
                    ...field.options!,
                    {
                      id: `opt_${Date.now().toString(36)}`,
                      label: `Option ${field.options!.length + 1}`,
                      value: `Option ${field.options!.length + 1}`,
                    },
                  ];
                  updateField({ options: nextOpts });
                }}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline self-start"
              >
                + Add option
              </button>
            </div>
          )}

          {field.type !== 'section' && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Required
              </span>
              <ToggleSwitch
                label="Required field"
                checked={field.required}
                onChange={(checked) => updateField({ required: checked })}
              />
            </div>
          )}

          {field.type !== 'section' && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Half width
              </span>
              <ToggleSwitch
                label="Half width field"
                checked={field.width === 'half'}
                onChange={(checked) => updateField({ width: checked ? 'half' : 'full' })}
              />
            </div>
          )}

          {isMultiStep && pageCount > 1 && (
            <label className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">Page</span>
              <select
                value={Math.min(field.pageIndex || 0, pageCount - 1)}
                onChange={(e) => {
                  const p = Number(e.target.value);
                  updateField({ pageIndex: p });
                  onJumpPage(p);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-[160px]"
              >
                {pageTitles.map((title, i) => (
                  <option key={i} value={i}>
                    {i + 1}. {title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </AccordionSection>

        <AccordionSection
          title="Logic"
          defaultOpen={focusSection === 'logic'}
          forceOpen={focusSection === 'logic'}
          badge={fieldRules.length}
        >
          {logicErrors.length > 0 && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-600 dark:text-red-400 flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{logicErrors[0]}</span>
            </div>
          )}

          {fieldRules.length === 0 ? (
            <p className="text-xs text-slate-400">
              No branching rules touch this field yet.
            </p>
          ) : (
            fieldRules.map((rule) => (
              <div
                key={rule.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-col gap-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">If</span>
                  <button
                    type="button"
                    onClick={() => deleteRule(rule.id)}
                    className="text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <select
                  value={rule.sourceFieldId}
                  onChange={(e) => updateRule(rule.id, { sourceFieldId: e.target.value })}
                  className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  {config.fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={rule.operator}
                    onChange={(e) =>
                      updateRule(rule.id, { operator: e.target.value as LogicOperator })
                    }
                    className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="equals">Equals</option>
                    <option value="not_equals">Not equals</option>
                    <option value="contains">Contains</option>
                    <option value="is_filled">Is filled</option>
                    <option value="is_empty">Is empty</option>
                  </select>
                  {rule.operator !== 'is_filled' && rule.operator !== 'is_empty' && (
                    <input
                      type="text"
                      placeholder="Value"
                      value={rule.value}
                      onChange={(e) => updateRule(rule.id, { value: e.target.value })}
                      className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={rule.action}
                    onChange={(e) => updateRule(rule.id, { action: e.target.value as LogicAction })}
                    className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="show">Show field</option>
                    <option value="hide">Hide field</option>
                    <option value="require">Make required</option>
                    <option value="jump_to_page">Jump to page</option>
                  </select>
                  {rule.action === 'jump_to_page' ? (
                    <select
                      value={Math.min(rule.targetPageIndex ?? 0, pageCount - 1)}
                      onChange={(e) =>
                        updateRule(rule.id, { targetPageIndex: Number(e.target.value) })
                      }
                      className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      {pageTitles.map((title, i) => (
                        <option key={i} value={i}>
                          {i + 1}. {title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={rule.targetFieldId || ''}
                      onChange={(e) => updateRule(rule.id, { targetFieldId: e.target.value })}
                      className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      {config.fields.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ))
          )}

          <button
            type="button"
            onClick={addRuleForField}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline self-start"
          >
            + Add rule
          </button>
        </AccordionSection>

        <AccordionSection title="Advanced" defaultOpen={false}>
          {field.type === 'file_upload' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-500">Max size (MB)</span>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={field.validation?.maxFileSizeMb ?? 5}
                  onChange={(e) =>
                    updateField({
                      validation: { ...field.validation, maxFileSizeMb: Number(e.target.value) },
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-500">Allowed types</span>
                <input
                  type="text"
                  placeholder="PDF, PNG, JPG"
                  value={field.validation?.allowedFileTypes || ''}
                  onChange={(e) =>
                    updateField({
                      validation: { ...field.validation, allowedFileTypes: e.target.value },
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </label>
            </div>
          )}

          {field.type !== 'section' && (
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-slate-500">Custom error message</span>
              <input
                type="text"
                placeholder="Shown when validation fails"
                value={field.validation?.errorMessage || ''}
                onChange={(e) =>
                  updateField({
                    validation: { ...field.validation, errorMessage: e.target.value },
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </label>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onDuplicate(field)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => onDelete(field.id)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </AccordionSection>
      </div>
    </div>
  );
}

interface LogicInspectorProps {
  config: FormConfig;
  pageCount: number;
  pageTitles: string[];
  onChange: (next: FormConfig) => void;
  onClose: () => void;
}

export function LogicInspector({
  config,
  pageCount,
  pageTitles,
  onChange,
  onClose,
}: LogicInspectorProps) {
  const logicErrors = detectLogicCycles(config.logicRules || []);

  const addRule = () => {
    const first = config.fields[0];
    const second = config.fields[1] || first;
    if (!first) return;
    const newRule: ConditionalRule = {
      id: `rule_${Date.now().toString(36)}`,
      sourceFieldId: first.id,
      operator: 'equals',
      value: '',
      action: 'show',
      targetFieldId: second?.id,
    };
    onChange({ ...config, logicRules: [...config.logicRules, newRule] });
  };

  const updateRule = (id: string, patch: Partial<ConditionalRule>) => {
    onChange({
      ...config,
      logicRules: config.logicRules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const deleteRule = (id: string) => {
    onChange({ ...config, logicRules: config.logicRules.filter((r) => r.id !== id) });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="h-12 px-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close logic panel"
          className="p-1 -ml-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          Form Logic ({config.logicRules.length})
        </span>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-4 flex flex-col gap-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Show, hide, require fields, or jump to another page based on answers.
        </p>

        {logicErrors.length > 0 && (
          <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{logicErrors[0]}</span>
          </div>
        )}

        {config.logicRules.length === 0 ? (
          <div className="py-8 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center flex flex-col items-center gap-2">
            <p className="text-xs text-slate-400">No branching rules yet.</p>
            <button
              type="button"
              onClick={addRule}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:opacity-90"
            >
              Add first rule
            </button>
          </div>
        ) : (
          <>
            {config.logicRules.map((rule) => (
              <div
                key={rule.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-col gap-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500">When</span>
                  <button
                    type="button"
                    onClick={() => deleteRule(rule.id)}
                    className="text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <select
                  value={rule.sourceFieldId}
                  onChange={(e) => updateRule(rule.id, { sourceFieldId: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  {config.fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={rule.operator}
                    onChange={(e) =>
                      updateRule(rule.id, { operator: e.target.value as LogicOperator })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="equals">Equals</option>
                    <option value="not_equals">Not equals</option>
                    <option value="contains">Contains</option>
                    <option value="is_filled">Is filled</option>
                    <option value="is_empty">Is empty</option>
                  </select>
                  {rule.operator !== 'is_filled' && rule.operator !== 'is_empty' && (
                    <input
                      type="text"
                      placeholder="Value"
                      value={rule.value}
                      onChange={(e) => updateRule(rule.id, { value: e.target.value })}
                      className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={rule.action}
                    onChange={(e) => updateRule(rule.id, { action: e.target.value as LogicAction })}
                    className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="show">Show field</option>
                    <option value="hide">Hide field</option>
                    <option value="require">Make required</option>
                    <option value="jump_to_page">Jump to page</option>
                  </select>
                  {rule.action === 'jump_to_page' ? (
                    <select
                      value={Math.min(rule.targetPageIndex ?? 0, pageCount - 1)}
                      onChange={(e) =>
                        updateRule(rule.id, { targetPageIndex: Number(e.target.value) })
                      }
                      className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      {pageTitles.map((title, i) => (
                        <option key={i} value={i}>
                          {i + 1}. {title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={rule.targetFieldId || ''}
                      onChange={(e) => updateRule(rule.id, { targetFieldId: e.target.value })}
                      className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      {config.fields.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={addRule}
              className="w-full py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400"
            >
              + Add rule
            </button>
          </>
        )}
      </div>
    </div>
  );
}
