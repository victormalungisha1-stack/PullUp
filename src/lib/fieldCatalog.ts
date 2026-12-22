import React from 'react';
import {
  AlignLeft,
  Calendar,
  CheckSquare,
  ChevronDown,
  CircleDot,
  Clock,
  Hash,
  Heading,
  Image as ImageIcon,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Type,
  Upload,
} from 'lucide-react';
import type { FieldType, FormField } from '../types/pullup.ts';

export type FieldCategory =
  | 'Frequently used'
  | 'Text'
  | 'Choices'
  | 'Contact info'
  | 'Time & number'
  | 'Rating & scale'
  | 'Files & layout';

export interface FieldCatalogItem {
  type: FieldType;
  label: string;
  tileLabel: string;
  category: FieldCategory;
  frequent?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  badgeBg: string;
  badgeText: string;
}

export const FIELD_CATALOG: FieldCatalogItem[] = [
  {
    type: 'short_text',
    label: 'Short answer',
    tileLabel: 'Short answer',
    category: 'Text',
    frequent: true,
    icon: Type,
    badgeBg: 'bg-emerald-50 dark:bg-emerald-500/15',
    badgeText: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    type: 'long_text',
    label: 'Long answer',
    tileLabel: 'Long answer',
    category: 'Text',
    icon: AlignLeft,
    badgeBg: 'bg-emerald-50 dark:bg-emerald-500/15',
    badgeText: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    type: 'section',
    label: 'Section heading',
    tileLabel: 'Heading',
    category: 'Files & layout',
    icon: Heading,
    badgeBg: 'bg-slate-100 dark:bg-slate-700/60',
    badgeText: 'text-slate-600 dark:text-slate-300',
  },
  {
    type: 'multiple_choice',
    label: 'Multiple choice',
    tileLabel: 'Multiple choice',
    category: 'Choices',
    frequent: true,
    icon: CircleDot,
    badgeBg: 'bg-amber-50 dark:bg-amber-500/15',
    badgeText: 'text-amber-600 dark:text-amber-400',
  },
  {
    type: 'dropdown',
    label: 'Dropdown',
    tileLabel: 'Dropdown',
    category: 'Choices',
    icon: ChevronDown,
    badgeBg: 'bg-amber-50 dark:bg-amber-500/15',
    badgeText: 'text-amber-600 dark:text-amber-400',
  },
  {
    type: 'image_choice',
    label: 'Picture choice',
    tileLabel: 'Picture choice',
    category: 'Choices',
    icon: ImageIcon,
    badgeBg: 'bg-amber-50 dark:bg-amber-500/15',
    badgeText: 'text-amber-600 dark:text-amber-400',
  },
  {
    type: 'checkboxes',
    label: 'Checkboxes',
    tileLabel: 'Checkboxes',
    category: 'Choices',
    icon: CheckSquare,
    badgeBg: 'bg-amber-50 dark:bg-amber-500/15',
    badgeText: 'text-amber-600 dark:text-amber-400',
  },
  {
    type: 'consent',
    label: 'Consent',
    tileLabel: 'Consent',
    category: 'Choices',
    icon: ShieldCheck,
    badgeBg: 'bg-amber-50 dark:bg-amber-500/15',
    badgeText: 'text-amber-600 dark:text-amber-400',
  },
  {
    type: 'email',
    label: 'Email input',
    tileLabel: 'Email input',
    category: 'Contact info',
    frequent: true,
    icon: Mail,
    badgeBg: 'bg-teal-50 dark:bg-teal-500/15',
    badgeText: 'text-teal-600 dark:text-teal-400',
  },
  {
    type: 'phone',
    label: 'Phone number',
    tileLabel: 'Phone',
    category: 'Contact info',
    icon: Phone,
    badgeBg: 'bg-teal-50 dark:bg-teal-500/15',
    badgeText: 'text-teal-600 dark:text-teal-400',
  },
  {
    type: 'location',
    label: 'Location',
    tileLabel: 'Location',
    category: 'Contact info',
    icon: MapPin,
    badgeBg: 'bg-teal-50 dark:bg-teal-500/15',
    badgeText: 'text-teal-600 dark:text-teal-400',
  },
  {
    type: 'date',
    label: 'Date picker',
    tileLabel: 'Date picker',
    category: 'Time & number',
    icon: Calendar,
    badgeBg: 'bg-violet-50 dark:bg-violet-500/15',
    badgeText: 'text-violet-600 dark:text-violet-400',
  },
  {
    type: 'time',
    label: 'Time picker',
    tileLabel: 'Time picker',
    category: 'Time & number',
    icon: Clock,
    badgeBg: 'bg-violet-50 dark:bg-violet-500/15',
    badgeText: 'text-violet-600 dark:text-violet-400',
  },
  {
    type: 'number',
    label: 'Number',
    tileLabel: 'Number',
    category: 'Time & number',
    icon: Hash,
    badgeBg: 'bg-sky-50 dark:bg-sky-500/15',
    badgeText: 'text-sky-600 dark:text-sky-400',
  },
  {
    type: 'rating',
    label: 'Star rating',
    tileLabel: 'Star rating',
    category: 'Rating & scale',
    icon: Star,
    badgeBg: 'bg-rose-50 dark:bg-rose-500/15',
    badgeText: 'text-rose-500 dark:text-rose-400',
  },
  {
    type: 'slider',
    label: 'Slider',
    tileLabel: 'Slider',
    category: 'Rating & scale',
    icon: SlidersHorizontal,
    badgeBg: 'bg-rose-50 dark:bg-rose-500/15',
    badgeText: 'text-rose-500 dark:text-rose-400',
  },
  {
    type: 'file_upload',
    label: 'File uploader',
    tileLabel: 'File uploader',
    category: 'Files & layout',
    icon: Upload,
    badgeBg: 'bg-cyan-50 dark:bg-cyan-500/15',
    badgeText: 'text-cyan-600 dark:text-cyan-400',
  },
];

export const FIELD_CATALOG_MAP = new Map<FieldType, FieldCatalogItem>(
  FIELD_CATALOG.map((item) => [item.type, item]),
);

export const FIELD_CATEGORIES_ORDER: Exclude<FieldCategory, 'Frequently used'>[] = [
  'Text',
  'Choices',
  'Contact info',
  'Time & number',
  'Rating & scale',
  'Files & layout',
];

export function buildNewField(type: FieldType, pageIndex: number): FormField {
  const needsOptions =
    type === 'multiple_choice' ||
    type === 'dropdown' ||
    type === 'checkboxes' ||
    type === 'image_choice';
  const id = `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const meta = FIELD_CATALOG_MAP.get(type);
  return {
    id,
    type,
    label:
      type === 'consent'
        ? 'I agree to the privacy notice and guidelines.'
        : type === 'section'
          ? 'Section heading'
          : meta?.label || 'Question',
    placeholder: '',
    description: '',
    required: type !== 'section',
    pageIndex,
    width: 'full',
    options: needsOptions
      ? [
          { id: `o1_${id}`, label: 'Option 1', value: 'Option 1' },
          { id: `o2_${id}`, label: 'Option 2', value: 'Option 2' },
        ]
      : undefined,
    validation: type === 'slider' ? { min: 0, max: 100, step: 1 } : undefined,
  };
}
