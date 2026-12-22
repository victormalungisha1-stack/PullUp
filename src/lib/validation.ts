import type {
  ConditionalRule,
  FormConfig,
  FormField,
  SmartAction,
} from '../types/pullup.ts';

const UNSAFE_SCHEMES = ['javascript:', 'data:', 'vbscript:', 'file:', 'blob:'];

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
  isExternal: boolean;
  detectedType?: 'whatsapp' | 'telegram' | 'download' | 'website';
}

export function validateSmartActionUrl(rawUrl: string): UrlValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', error: 'Destination URL is required.', isExternal: false };
  }

  const lower = trimmed.toLowerCase();
  for (const scheme of UNSAFE_SCHEMES) {
    if (lower.startsWith(scheme)) {
      return {
        valid: false,
        normalizedUrl: '',
        error: `Unsafe URL scheme (${scheme}) is not allowed.`,
        isExternal: false,
      };
    }
  }

  // Allow safe root-relative paths (e.g. hosted downloadable files)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return {
      valid: true,
      normalizedUrl: trimmed,
      isExternal: false,
      detectedType: lower.endsWith('.pdf') ? 'download' : 'website',
    };
  }

  // If user pasted domain without scheme (like chat.whatsapp.com/...), reject ambiguous non-https except safe auto-hint
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Please enter a full HTTPS link starting with https://',
      isExternal: false,
    };
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && parsed.hostname === 'localhost')) {
      return {
        valid: false,
        normalizedUrl: '',
        error: 'Only secure https:// links are allowed on published forms.',
        isExternal: false,
      };
    }
    const host = parsed.hostname.toLowerCase();
    let detectedType: UrlValidationResult['detectedType'] = 'website';
    if (host.includes('whatsapp.com') || host === 'wa.me') {
      detectedType = 'whatsapp';
    } else if (host === 't.me' || host.includes('telegram.me') || host.includes('telegram.org')) {
      detectedType = 'telegram';
    } else if (/\.(pdf|docx?|xlsx?|pptx?|zip)$/i.test(parsed.pathname)) {
      detectedType = 'download';
    }

    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      isExternal: true,
      detectedType,
    };
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Enter a valid URL (for example, https://chat.whatsapp.com/...).',
      isExternal: false,
    };
  }
}

export function validateSmartActionsForPublish(actions: SmartAction[], hideAll: boolean): string[] {
  if (hideAll) return [];
  const errors: string[] = [];
  for (const action of actions) {
    if (!action.enabled || action.placements.length === 0) continue;
    const label = action.internalName || action.label || 'Untitled button';
    if (!action.label.trim()) {
      errors.push(`Smart Action "${label}" needs visible button text.`);
    }
    const check = validateSmartActionUrl(action.destination);
    if (!check.valid) {
      errors.push(`Smart Action "${label}": ${check.error}`);
    }
  }
  return errors;
}

export function evaluateRuleCondition(
  rule: ConditionalRule,
  answers: Record<string, unknown>,
): boolean {
  const raw = answers[rule.sourceFieldId];
  const targetValue = (rule.value ?? '').trim().toLowerCase();

  if (rule.operator === 'is_filled') {
    if (Array.isArray(raw)) return raw.length > 0;
    return raw !== undefined && raw !== null && String(raw).trim() !== '';
  }
  if (rule.operator === 'is_empty') {
    if (Array.isArray(raw)) return raw.length === 0;
    return raw === undefined || raw === null || String(raw).trim() === '';
  }

  if (rule.operator === 'greater_than' || rule.operator === 'less_than') {
    const numA = Number(raw);
    const numB = Number(rule.value);
    if (Number.isNaN(numA) || Number.isNaN(numB)) return false;
    return rule.operator === 'greater_than' ? numA > numB : numA < numB;
  }

  if (Array.isArray(raw)) {
    const items = raw.map((x) => String(x).trim().toLowerCase());
    if (rule.operator === 'equals') return items.includes(targetValue);
    if (rule.operator === 'not_equals') return !items.includes(targetValue);
    if (rule.operator === 'contains') return items.some((x) => x.includes(targetValue));
  }

  const str = String(raw ?? '').trim().toLowerCase();
  if (rule.operator === 'equals') return str === targetValue;
  if (rule.operator === 'not_equals') return str !== targetValue;
  if (rule.operator === 'contains') return str.includes(targetValue);
  return false;
}

export function computeFieldVisibilityAndRequirements(
  fields: FormField[],
  rules: ConditionalRule[],
  answers: Record<string, unknown>,
): { visibleIds: Set<string>; requiredIds: Set<string>; jumpToPage: number | null } {
  const visibleIds = new Set<string>(fields.map((f) => f.id));
  const requiredIds = new Set<string>(fields.filter((f) => f.required).map((f) => f.id));
  let jumpToPage: number | null = null;

  // Any field targeted by a 'show' rule starts hidden unless at least one matching 'show' rule triggers
  const showTargeted = new Set<string>();
  const showMatched = new Set<string>();

  for (const rule of rules) {
    if (rule.action === 'show' && rule.targetFieldId) {
      showTargeted.add(rule.targetFieldId);
    }
  }

  for (const id of showTargeted) {
    visibleIds.delete(id);
  }

  for (const rule of rules) {
    const matched = evaluateRuleCondition(rule, answers);
    if (rule.action === 'show' && rule.targetFieldId && matched) {
      showMatched.add(rule.targetFieldId);
    } else if (rule.action === 'hide' && rule.targetFieldId && matched) {
      visibleIds.delete(rule.targetFieldId);
    } else if (rule.action === 'require' && rule.targetFieldId && matched) {
      requiredIds.add(rule.targetFieldId);
    } else if (rule.action === 'jump_to_page' && typeof rule.targetPageIndex === 'number' && matched) {
      jumpToPage = rule.targetPageIndex;
    }
  }

  for (const id of showMatched) {
    visibleIds.add(id);
  }

  return { visibleIds, requiredIds, jumpToPage };
}

export function detectLogicCycles(rules: ConditionalRule[]): string[] {
  const errors: string[] = [];
  const graph = new Map<string, string[]>();

  for (const rule of rules) {
    if (!rule.targetFieldId || (rule.action !== 'show' && rule.action !== 'hide')) continue;
    if (rule.sourceFieldId === rule.targetFieldId) {
      errors.push('A conditional rule cannot target the same field it depends on.');
      continue;
    }
    const edges = graph.get(rule.sourceFieldId) ?? [];
    edges.push(rule.targetFieldId);
    graph.set(rule.sourceFieldId, edges);
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();

  function dfs(node: string): boolean {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;
    visiting.add(node);
    for (const neighbor of graph.get(node) ?? []) {
      if (dfs(neighbor)) return true;
    }
    visiting.delete(node);
    visited.add(node);
    return false;
  }

  for (const node of graph.keys()) {
    if (dfs(node)) {
      errors.push('Circular conditional logic detected. Please break the loop before publishing.');
      break;
    }
  }

  return errors;
}

export function validateAnswersForConfig(
  config: FormConfig,
  answers: Record<string, unknown>,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  const { visibleIds, requiredIds } = computeFieldVisibilityAndRequirements(
    config.fields,
    config.logicRules,
    answers,
  );

  for (const field of config.fields) {
    if (field.type === 'section') continue;
    if (!visibleIds.has(field.id)) continue;

    const raw = answers[field.id];
    const isEmpty =
      raw === undefined ||
      raw === null ||
      (typeof raw === 'string' && raw.trim() === '') ||
      (Array.isArray(raw) && raw.length === 0) ||
      (field.type === 'consent' && raw !== true);

    if (requiredIds.has(field.id) && isEmpty) {
      fieldErrors[field.id] =
        field.validation?.errorMessage ||
        (field.type === 'consent'
          ? 'Please confirm your acknowledgement to continue.'
          : 'This field is required.');
      continue;
    }

    if (isEmpty) continue;

    if (field.type === 'email') {
      const email = String(raw).trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        fieldErrors[field.id] = 'Please enter a valid email address.';
      }
    } else if (field.type === 'phone') {
      const phone = String(raw).trim();
      if (!/^[+\d][\d\s().-]{6,22}$/.test(phone)) {
        fieldErrors[field.id] = 'Please enter a valid phone number.';
      }
    } else if (field.type === 'number' || field.type === 'slider') {
      const num = Number(raw);
      if (Number.isNaN(num)) {
        fieldErrors[field.id] = 'Please enter a valid number.';
      } else {
        if (typeof field.validation?.min === 'number' && num < field.validation.min) {
          fieldErrors[field.id] = `Value must be at least ${field.validation.min}.`;
        }
        if (typeof field.validation?.max === 'number' && num > field.validation.max) {
          fieldErrors[field.id] = `Value must be no more than ${field.validation.max}.`;
        }
      }
    } else if ((field.type === 'short_text' || field.type === 'long_text') && typeof raw === 'string') {
      if (typeof field.validation?.minLength === 'number' && raw.trim().length < field.validation.minLength) {
        fieldErrors[field.id] = `Minimum ${field.validation.minLength} characters required.`;
      }
      if (typeof field.validation?.maxLength === 'number' && raw.trim().length > field.validation.maxLength) {
        fieldErrors[field.id] = `Maximum ${field.validation.maxLength} characters allowed.`;
      }
    }
  }

  return fieldErrors;
}

// Neutralize spreadsheet formula injection while preserving phone numbers and leading zeros
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = Array.isArray(value)
    ? value.map((item) => String(item)).join('; ')
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);

  // Prefix cells that start with formula triggers to prevent spreadsheet injection
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value);
  const needsQuotes = /[",\n\r]/.test(safe) || /^0\d+/.test(safe);
  const escaped = safe.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

// WCAG Contrast ratio helper
function hexToRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  if (!a || !b) return 21;
  const lumA = relativeLuminance(a);
  const lumB = relativeLuminance(b);
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (bright + 0.05) / (dark + 0.05);
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 56) || 'form'
  );
}
