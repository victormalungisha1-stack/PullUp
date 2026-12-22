import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { FieldType } from '../types/pullup.ts';
import {
  FIELD_CATALOG,
  FIELD_CATEGORIES_ORDER,
  type FieldCatalogItem,
} from '../lib/fieldCatalog.ts';

interface FieldPaletteProps {
  onAddField: (type: FieldType) => void;
  onStartDragNewField: (type: FieldType) => void;
  onEndDrag: () => void;
}

export function FieldPalette({
  onAddField,
  onStartDragNewField,
  onEndDrag,
}: FieldPaletteProps) {
  const [query, setQuery] = useState('');

  const trimmed = query.trim().toLowerCase();

  const sections = useMemo(() => {
    if (trimmed) {
      const matches = FIELD_CATALOG.filter(
        (item) =>
          item.label.toLowerCase().includes(trimmed) ||
          item.tileLabel.toLowerCase().includes(trimmed) ||
          item.category.toLowerCase().includes(trimmed),
      );
      return matches.length > 0 ? [{ title: 'Results', items: matches }] : [];
    }

    const result: Array<{ title: string; items: FieldCatalogItem[] }> = [
      {
        title: 'Frequently used',
        items: FIELD_CATALOG.filter((item) => item.frequent),
      },
    ];
    for (const cat of FIELD_CATEGORIES_ORDER) {
      const items = FIELD_CATALOG.filter((item) => item.category === cat);
      if (items.length > 0) result.push({ title: cat, items });
    }
    return result;
  }, [trimmed]);

  return (
    <aside className="w-[272px] shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] flex flex-col min-h-0">
      {/* Sticky Search */}
      <div className="p-3 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search fields"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors"
          />
        </div>
      </div>

      {/* Categorized 3-column draggable tiles */}
      <div className="flex-1 overflow-y-auto studio-scroll p-3 flex flex-col gap-5">
        {sections.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">
            No fields match &ldquo;{query}&rdquo;
          </p>
        ) : (
          sections.map((section) => (
            <section key={section.title} className="flex flex-col gap-2">
              <h3 className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 px-0.5">
                {section.title}
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={`${section.title}-${item.type}`}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        onStartDragNewField(item.type);
                        e.dataTransfer.effectAllowed = 'copy';
                        e.dataTransfer.setData(
                          'text/plain',
                          JSON.stringify({ kind: 'new', fieldType: item.type }),
                        );
                      }}
                      onDragEnd={onEndDrag}
                      onClick={() => onAddField(item.type)}
                      title={`Click to add or drag "${item.label}" onto the form`}
                      className="group flex flex-col items-center justify-start gap-1.5 py-2.5 px-1 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-sm cursor-grab active:cursor-grabbing transition-all select-none"
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-transform group-hover:scale-105 ${item.badgeBg}`}
                      >
                        <Icon className={`w-4 h-4 ${item.badgeText}`} />
                      </span>
                      <span className="text-[10px] leading-tight font-medium text-slate-700 dark:text-slate-300 text-center line-clamp-2">
                        {item.tileLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </aside>
  );
}
