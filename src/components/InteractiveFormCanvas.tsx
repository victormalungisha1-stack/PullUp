import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  GitBranch,
  GripVertical,
  Monitor,
  MoreVertical,
  Paintbrush,
  Plus,
  Settings,
  Smartphone,
  Star,
  Tablet,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  FieldType,
  FormConfig,
  FormField,
  SmartActionPlacement,
} from '../types/pullup.ts';
import { hexToRgba } from '../lib/validation.ts';
import { SmartActionIconGlyph } from './FormRenderer.tsx';

export type DragPayload =
  | { kind: 'existing'; fieldId: string }
  | { kind: 'new'; fieldType: FieldType };

interface InteractiveFormCanvasProps {
  config: FormConfig;
  activeScreen: SmartActionPlacement;
  activePageIndex: number;
  pageCount: number;
  pageTitles: string[];
  selectedFieldId: string | null;
  previewDevice: 'desktop' | 'tablet' | 'mobile';
  rightPanelMode: 'none' | 'field' | 'theme' | 'logic' | 'settings' | 'actions';
  externalDrag: DragPayload | null;
  onChange: (next: FormConfig) => void;
  onSelectScreen: (screen: SmartActionPlacement) => void;
  onSelectPage: (pageIdx: number) => void;
  onSelectField: (fieldId: string | null, focusSection?: 'basic' | 'logic') => void;
  onChangeDevice: (device: 'desktop' | 'tablet' | 'mobile') => void;
  onOpenTheme: () => void;
  onOpenLogic: () => void;
  onAddPage: () => void;
  onRenamePage: (pageIdx: number, title: string) => void;
  onMovePage: (pageIdx: number, delta: -1 | 1) => void;
  onDeletePage: (pageIdx: number) => void;
  onDuplicateField: (field: FormField) => void;
  onDeleteField: (fieldId: string) => void;
  onDropPayload: (
    payload: DragPayload,
    target: { kind: 'field'; fieldId: string; position: 'before' | 'after' } | { kind: 'end'; pageIndex: number },
  ) => void;
  onClearDrag: () => void;
}

export function InteractiveFormCanvas({
  config,
  activeScreen,
  activePageIndex,
  pageCount,
  pageTitles,
  selectedFieldId,
  previewDevice,
  rightPanelMode,
  externalDrag,
  onChange,
  onSelectScreen,
  onSelectPage,
  onSelectField,
  onChangeDevice,
  onOpenTheme,
  onOpenLogic,
  onAddPage,
  onRenamePage,
  onMovePage,
  onDeletePage,
  onDuplicateField,
  onDeleteField,
  onDropPayload,
  onClearDrag,
}: InteractiveFormCanvasProps) {
  const { design, welcome, confirmation, behavior, fields } = config;
  const isMultiStep = behavior.layoutMode === 'multistep';

  const [localDrag, setLocalDrag] = useState<DragPayload | null>(null);
  const localDragRef = useRef<DragPayload | null>(null);
  const [dropIndicator, setDropIndicator] = useState<
    { kind: 'field'; fieldId: string; position: 'before' | 'after' } | { kind: 'end' } | null
  >(null);
  const [pageMenuOpen, setPageMenuOpen] = useState<number | null>(null);
  const [renamingPage, setRenamingPage] = useState<number | null>(null);

  const activeDrag = externalDrag ?? localDrag;

  const pageFields = isMultiStep
    ? fields.filter((f) => Math.min(Math.max(0, f.pageIndex || 0), pageCount - 1) === activePageIndex)
    : fields;

  const inputRadius =
    design.inputShape === 'pill' ? '9999px' : design.inputShape === 'square' ? '2px' : '10px';
  const cardBgRgba = hexToRgba(design.cardBackgroundColor, design.cardOpacity / 100);
  const overlayBgRgba = hexToRgba(design.overlayColor, design.overlayDarkness / 100);
  const shadowAlpha = (design.cardShadowIntensity / 100) * 0.35;
  const cardShadow =
    design.cardShadowIntensity > 0
      ? `0 20px 50px -16px rgba(2, 6, 23, ${shadowAlpha.toFixed(2)}), 0 4px 14px -4px rgba(2, 6, 23, ${(
          shadowAlpha * 0.4
        ).toFixed(2)})`
      : '0 2px 12px rgba(2, 6, 23, 0.06)';

  const bgStyle: React.CSSProperties =
    design.backgroundType === 'gradient'
      ? {
          backgroundImage: `linear-gradient(${design.backgroundGradientAngle}deg, ${design.backgroundGradientFrom}, ${design.backgroundGradientTo})`,
        }
      : {
          backgroundColor: design.backgroundColor,
        };

  const resolvePayload = (e: React.DragEvent): DragPayload | null => {
    if (externalDrag) return externalDrag;
    if (localDragRef.current) return localDragRef.current;
    try {
      const parsed = JSON.parse(e.dataTransfer.getData('text/plain')) as DragPayload;
      if (parsed?.kind === 'existing' || parsed?.kind === 'new') return parsed;
    } catch {
      // Ignore malformed payloads
    }
    return null;
  };

  const handleDragEnd = () => {
    localDragRef.current = null;
    setLocalDrag(null);
    setDropIndicator(null);
    onClearDrag();
  };

  const updateFieldLabel = (fieldId: string, label: string) => {
    onChange({
      ...config,
      fields: config.fields.map((f) => (f.id === fieldId ? { ...f, label } : f)),
    });
  };

  const renderSmartActions = (placement: SmartActionPlacement) => {
    if (config.hideAllSmartActions) return null;
    const actions = config.smartActions
      .filter((a) => a.enabled && a.placements.includes(placement))
      .sort((a, b) => a.order - b.order);
    if (actions.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-2 pt-2">
        {actions.map((a) => (
          <span
            key={a.id}
            style={{
              backgroundColor: a.style === 'filled' ? a.backgroundColor : 'transparent',
              color: a.style === 'filled' ? a.textColor : a.backgroundColor,
              borderColor: a.backgroundColor,
              borderRadius: `${a.borderRadius}px`,
              fontSize: `${Math.min(15, a.fontSize)}px`,
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-medium ${
              a.style === 'outline' ? 'border' : ''
            }`}
          >
            <SmartActionIconGlyph icon={a.icon} className="w-3.5 h-3.5" />
            {a.label}
          </span>
        ))}
      </div>
    );
  };

  const renderFieldPreview = (field: FormField) => {
    const commonInputStyle: React.CSSProperties = {
      backgroundColor: design.inputBackgroundColor,
      borderColor: design.inputBorderColor,
      color: design.textColor,
      borderRadius: inputRadius,
      fontSize: `${Math.min(16, design.bodySize)}px`,
    };

    if (field.type === 'section') {
      return field.description ? (
        <p className="text-xs mt-1" style={{ color: design.mutedTextColor }}>
          {field.description}
        </p>
      ) : null;
    }

    if (field.type === 'consent') {
      return (
        <div className="flex items-start gap-2.5 pt-0.5">
          <span
            className="w-4 h-4 mt-0.5 rounded border shrink-0"
            style={{ borderColor: design.inputBorderColor, backgroundColor: design.inputBackgroundColor }}
          />
          <input
            type="text"
            value={field.label}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => updateFieldLabel(field.id, e.target.value)}
            style={{ color: design.textColor, fontSize: `${Math.max(13, design.bodySize - 1)}px` }}
            className="flex-1 bg-transparent focus:outline-none focus:bg-blue-500/5 rounded px-1 -ml-1"
          />
        </div>
      );
    }

    if (field.type === 'long_text') {
      return (
        <div
          style={{ ...commonInputStyle, borderRadius: design.inputShape === 'pill' ? '14px' : inputRadius }}
          className="w-full h-20 px-3 py-2 border text-xs opacity-75"
        >
          {field.placeholder || 'Long answer text...'}
        </div>
      );
    }

    if (field.type === 'dropdown') {
      return (
        <div
          style={commonInputStyle}
          className="w-full px-3 py-2 border flex items-center justify-between text-xs opacity-85"
        >
          <span>{field.placeholder || 'Select an option...'}</span>
          <span className="opacity-50">▾</span>
        </div>
      );
    }

    if (field.type === 'multiple_choice' || field.type === 'checkboxes') {
      return (
        <div className="flex flex-col gap-1.5">
          {(field.options || []).map((opt) => (
            <div
              key={opt.id}
              style={{
                borderRadius: inputRadius,
                borderColor: design.inputBorderColor,
                backgroundColor: design.inputBackgroundColor,
                color: design.textColor,
              }}
              className="flex items-center gap-2.5 px-3 py-2 border text-xs"
            >
              <span
                className={`w-3.5 h-3.5 border shrink-0 ${
                  field.type === 'multiple_choice' ? 'rounded-full' : 'rounded'
                }`}
                style={{ borderColor: design.mutedTextColor }}
              />
              <span>{opt.label}</span>
            </div>
          ))}
        </div>
      );
    }

    if (field.type === 'image_choice') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {(field.options || []).map((opt) => (
            <div
              key={opt.id}
              style={{
                borderRadius: inputRadius,
                borderColor: design.inputBorderColor,
                backgroundColor: design.inputBackgroundColor,
                color: design.textColor,
              }}
              className="overflow-hidden border"
            >
              {opt.imageUrl ? (
                <img
                  src={opt.imageUrl}
                  alt={opt.label}
                  referrerPolicy="no-referrer"
                  className="w-full h-16 object-cover"
                />
              ) : (
                <div
                  className="w-full h-14 flex items-center justify-center text-[11px]"
                  style={{
                    backgroundColor: hexToRgba(design.accentColor, 0.1),
                    color: design.accentColor,
                  }}
                >
                  {opt.label}
                </div>
              )}
              <div className="px-2 py-1.5 text-[11px] font-medium truncate">{opt.label}</div>
            </div>
          ))}
        </div>
      );
    }

    if (field.type === 'slider') {
      return (
        <div className="py-1.5 flex items-center gap-3">
          <span className="text-[11px] tabular-nums" style={{ color: design.mutedTextColor }}>
            {field.validation?.min ?? 0}
          </span>
          <div className="flex-1 h-1.5 rounded-full bg-slate-300/70 relative">
            <span
              className="absolute top-1/2 -translate-y-1/2 left-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow"
              style={{ backgroundColor: design.accentColor }}
            />
          </div>
          <span className="text-[11px] tabular-nums" style={{ color: design.mutedTextColor }}>
            {field.validation?.max ?? 100}
          </span>
        </div>
      );
    }

    if (field.type === 'rating') {
      return (
        <div className="flex items-center gap-1.5 py-0.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              className="w-6 h-6"
              color={n <= 3 ? design.accentColor : design.mutedTextColor}
              fill={n <= 3 ? hexToRgba(design.accentColor, 0.25) : 'transparent'}
            />
          ))}
        </div>
      );
    }

    if (field.type === 'file_upload') {
      return (
        <div
          style={{
            borderRadius: inputRadius,
            borderColor: design.inputBorderColor,
            backgroundColor: hexToRgba(design.accentColor, 0.04),
            color: design.mutedTextColor,
          }}
          className="flex flex-col items-center justify-center gap-1 py-4 px-3 border border-dashed text-xs"
        >
          <Upload className="w-4 h-4 opacity-70" />
          <span>Choose a file to attach</span>
        </div>
      );
    }

    return (
      <div
        style={commonInputStyle}
        className="w-full px-3 py-2 border text-xs opacity-75 truncate"
      >
        {field.placeholder ||
          (field.type === 'email'
            ? 'name@example.com'
            : field.type === 'phone'
              ? '+260 97 000 0000'
              : field.type === 'date'
                ? 'Select date...'
                : field.type === 'time'
                  ? 'Select time...'
                  : 'Type your answer...')}
      </div>
    );
  };

  const cardWidthClass =
    previewDevice === 'mobile'
      ? 'max-w-[390px]'
      : previewDevice === 'tablet'
        ? 'max-w-[640px]'
        : '';

  return (
    <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#F4F5F7] dark:bg-[#060A13] relative">
      {/* Top Floating Pill Strip (Theme + Device switcher) */}
      <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenTheme}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border shadow-sm transition-colors whitespace-nowrap ${
              rightPanelMode === 'theme'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                : 'bg-white dark:bg-[#10182B] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5" />
            Theme
          </button>
        </div>

        <div className="flex items-center gap-0.5 p-0.5 rounded-full bg-white dark:bg-[#10182B] border border-slate-200 dark:border-slate-700 shadow-sm">
          {(
            [
              { id: 'desktop', icon: Monitor, label: 'Desktop canvas' },
              { id: 'tablet', icon: Tablet, label: 'Tablet canvas' },
              { id: 'mobile', icon: Smartphone, label: 'Mobile canvas' },
            ] as const
          ).map((dev) => {
            const Icon = dev.icon;
            return (
              <button
                key={dev.id}
                type="button"
                aria-label={dev.label}
                onClick={() => onChangeDevice(dev.id)}
                className={`p-1.5 rounded-full transition-colors ${
                  previewDevice === dev.id
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable WYSIWYG Canvas Frame */}
      <div
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden studio-scroll px-4 sm:px-6 pb-4 flex justify-center"
        onClick={() => {
          onSelectField(null);
          setPageMenuOpen(null);
        }}
      >
        <div
          className={`relative w-full my-auto shrink-0 rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-lg flex flex-col items-center py-8 px-4 sm:px-8 transition-all ${
            previewDevice === 'desktop' ? 'max-w-[920px]' : cardWidthClass
          }`}
          style={{
            ...bgStyle,
            fontFamily: `"${design.fontFamily}", sans-serif`,
          }}
        >
          {/* Clipped background layers */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {design.backgroundType === 'image' && design.backgroundImageUrl && (
              <div
                className="absolute inset-0 bg-cover"
                style={{
                  backgroundImage: `url(${design.backgroundImageUrl})`,
                  backgroundPosition: design.backgroundPosition,
                  filter: design.backgroundBlur > 0 ? `blur(${design.backgroundBlur}px)` : undefined,
                  opacity: design.backgroundOpacity / 100,
                  transform: design.backgroundBlur > 0 ? 'scale(1.06)' : undefined,
                }}
              />
            )}
            <div className="absolute inset-0" style={{ backgroundColor: overlayBgRgba }} />
          </div>

          {/* Real Form Card Surface */}
          <div
            className="relative z-10 w-full transition-all"
            style={{
              maxWidth: `${previewDevice === 'mobile' ? 350 : design.cardMaxWidth}px`,
              backgroundColor: cardBgRgba,
              borderRadius: `${design.cardRadius}px`,
              borderWidth: `${design.cardBorderWidth}px`,
              borderStyle: design.cardBorderWidth > 0 ? 'solid' : 'none',
              borderColor: design.cardBorderColor,
              boxShadow: cardShadow,
              backdropFilter: design.cardGlassEffect ? 'blur(18px)' : undefined,
              WebkitBackdropFilter: design.cardGlassEffect ? 'blur(18px)' : undefined,
              padding: `${previewDevice === 'mobile' ? Math.min(24, design.cardPadding) : design.cardPadding}px`,
              textAlign: design.textAlign,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Optional Welcome Cover Image */}
            {activeScreen === 'welcome' && welcome.showCoverImage && welcome.coverImageUrl && (
              <div className="mb-5 -mx-2 -mt-2 rounded-xl overflow-hidden h-40">
                <img
                  src={welcome.coverImageUrl}
                  alt={welcome.headline}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Organization Brand Header */}
            {(design.logoUrl || design.organizationName) && (
              <div
                className={`flex items-center gap-2.5 mb-5 ${
                  design.textAlign === 'center' ? 'justify-center' : 'justify-start'
                }`}
              >
                {design.logoUrl && (
                  <img
                    src={design.logoUrl}
                    alt={design.organizationName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-lg object-cover border border-slate-200/50"
                  />
                )}
                {design.organizationName && (
                  <span
                    className="text-xs font-semibold tracking-wide"
                    style={{ color: design.mutedTextColor }}
                  >
                    {design.organizationName}
                  </span>
                )}
              </div>
            )}

            {/* Multi-step dot stepper (just like Fillout!) */}
            {activeScreen === 'registration' && isMultiStep && (
              <div className="flex items-center justify-center gap-2 mb-6 flex-wrap">
                {pageTitles.map((title, i) => {
                  const isActive = i === activePageIndex;
                  return (
                    <React.Fragment key={i}>
                      <button
                        type="button"
                        onClick={() => onSelectPage(i)}
                        className="inline-flex items-center gap-2 group focus:outline-none"
                      >
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition-all ${
                            isActive
                              ? 'scale-105'
                              : 'border-slate-300/80 hover:border-slate-400'
                          }`}
                          style={
                            isActive
                              ? { borderColor: design.textColor }
                              : undefined
                          }
                        >
                          {isActive && (
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: design.textColor }}
                            />
                          )}
                        </span>
                        {isActive && (
                          <span
                            className="text-xs font-semibold max-w-[140px] truncate"
                            style={{ color: design.textColor }}
                          >
                            {title}
                          </span>
                        )}
                      </button>
                      {i < pageTitles.length - 1 && (
                        <span
                          className="w-8 h-px"
                          style={{ backgroundColor: hexToRgba(design.textColor, 0.22) }}
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}

            {/* ================= WELCOME SCREEN (Inline Editable) ================= */}
            {activeScreen === 'welcome' && (
              <div className="flex flex-col gap-4 py-4">
                <input
                  type="text"
                  value={welcome.eyebrow}
                  placeholder="Optional eyebrow label..."
                  onChange={(e) =>
                    onChange({ ...config, welcome: { ...welcome, eyebrow: e.target.value } })
                  }
                  style={{ color: design.accentColor, textAlign: design.textAlign }}
                  className="w-full bg-transparent text-xs font-semibold focus:outline-none hover:bg-blue-500/5 focus:bg-blue-500/5 rounded px-1"
                />
                <input
                  type="text"
                  value={welcome.headline}
                  placeholder="Welcome headline"
                  onChange={(e) =>
                    onChange({ ...config, welcome: { ...welcome, headline: e.target.value } })
                  }
                  style={{
                    fontSize: `${design.headingSize}px`,
                    fontWeight: design.headingWeight,
                    color: design.textColor,
                    textAlign: design.textAlign,
                  }}
                  className="w-full bg-transparent leading-tight focus:outline-none hover:bg-blue-500/5 focus:bg-blue-500/5 rounded px-1"
                />
                <textarea
                  rows={2}
                  value={welcome.description}
                  placeholder="Describe what this form is for..."
                  onChange={(e) =>
                    onChange({ ...config, welcome: { ...welcome, description: e.target.value } })
                  }
                  style={{
                    fontSize: `${design.bodySize}px`,
                    color: design.mutedTextColor,
                    textAlign: design.textAlign,
                  }}
                  className="w-full bg-transparent resize-none focus:outline-none hover:bg-blue-500/5 focus:bg-blue-500/5 rounded px-1"
                />
                <div
                  className={`pt-2 flex ${
                    design.textAlign === 'center' ? 'justify-center' : 'justify-start'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectScreen('registration')}
                    style={{
                      backgroundColor: design.submitButtonColor,
                      color: design.submitButtonTextColor,
                      borderRadius: `${design.submitButtonRadius}px`,
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold shadow-sm"
                  >
                    <span>{welcome.buttonText || 'Get Started'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                {renderSmartActions('welcome')}
              </div>
            )}

            {/* ================= REGISTRATION PAGE (Drag & Drop WYSIWYG) ================= */}
            {activeScreen === 'registration' && (
              <div className="flex flex-col gap-4" style={{ textAlign: 'left' }}>
                {/* Editable Form Title & Description */}
                <div className="flex flex-col gap-1">
                  <input
                    type="text"
                    value={config.title}
                    placeholder="Form title..."
                    onChange={(e) => onChange({ ...config, title: e.target.value })}
                    style={{
                      fontSize: `${Math.max(20, design.headingSize - 2)}px`,
                      fontWeight: design.headingWeight,
                      color: design.textColor,
                      textAlign: design.textAlign,
                    }}
                    className="w-full bg-transparent leading-snug focus:outline-none hover:bg-blue-500/5 focus:bg-blue-500/5 rounded px-1 -mx-1"
                  />
                  <input
                    type="text"
                    value={config.description}
                    placeholder="Add a short subtitle or instruction..."
                    onChange={(e) => onChange({ ...config, description: e.target.value })}
                    style={{
                      fontSize: `${Math.max(13, design.bodySize - 1)}px`,
                      color: design.mutedTextColor,
                      textAlign: design.textAlign,
                    }}
                    className="w-full bg-transparent focus:outline-none hover:bg-blue-500/5 focus:bg-blue-500/5 rounded px-1 -mx-1"
                  />
                </div>

                {/* Draggable Fields Grid */}
                <div
                  className="grid grid-cols-2 gap-x-4 gap-y-4 min-h-[120px] pt-1"
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!dropIndicator || dropIndicator.kind !== 'end') {
                      setDropIndicator({ kind: 'end' });
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const payload = resolvePayload(e);
                    setDropIndicator(null);
                    setLocalDrag(null);
                    localDragRef.current = null;
                    if (payload) {
                      onDropPayload(payload, { kind: 'end', pageIndex: activePageIndex });
                    }
                  }}
                >
                  {pageFields.length === 0 ? (
                    <div
                      className={`col-span-full py-12 px-4 rounded-xl border-2 border-dashed text-center flex flex-col items-center justify-center gap-1.5 transition-colors ${
                        activeDrag || dropIndicator?.kind === 'end'
                          ? 'border-blue-500 bg-blue-500/10 text-blue-600'
                          : 'border-slate-300/80 text-slate-400'
                      }`}
                    >
                      <p className="text-sm font-medium">Drag a field here from the left</p>
                      <p className="text-xs opacity-75">Or click any field tile to add it to this page</p>
                    </div>
                  ) : (
                    pageFields.map((field) => {
                      const isSelected = field.id === selectedFieldId;
                      const isHalf = field.width === 'half' && previewDevice !== 'mobile';
                      const isBeingDragged =
                        activeDrag?.kind === 'existing' && activeDrag.fieldId === field.id;
                      const showBefore =
                        dropIndicator?.kind === 'field' &&
                        dropIndicator.fieldId === field.id &&
                        dropIndicator.position === 'before';
                      const showAfter =
                        dropIndicator?.kind === 'field' &&
                        dropIndicator.fieldId === field.id &&
                        dropIndicator.position === 'after';

                      return (
                        <div
                          key={field.id}
                          draggable
                          onDragStart={(e) => {
                            const payload: DragPayload = { kind: 'existing', fieldId: field.id };
                            localDragRef.current = payload;
                            setLocalDrag(payload);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', JSON.stringify(payload));
                          }}
                          onDragEnd={handleDragEnd}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const position: 'before' | 'after' =
                              e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
                            if (
                              dropIndicator?.kind !== 'field' ||
                              dropIndicator.fieldId !== field.id ||
                              dropIndicator.position !== position
                            ) {
                              setDropIndicator({ kind: 'field', fieldId: field.id, position });
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const position: 'before' | 'after' =
                              e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
                            const payload = resolvePayload(e);
                            setDropIndicator(null);
                            setLocalDrag(null);
                            localDragRef.current = null;
                            if (payload) {
                              onDropPayload(payload, { kind: 'field', fieldId: field.id, position });
                            }
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectField(field.id, 'basic');
                          }}
                          className={`group relative rounded-xl transition-all ${
                            isHalf ? 'col-span-1' : 'col-span-full'
                          } ${
                            isBeingDragged
                              ? 'opacity-35 ring-2 ring-dashed ring-blue-400'
                              : isSelected
                                ? 'ring-2 ring-slate-700/80 dark:ring-blue-500 bg-white/40 dark:bg-blue-500/5 px-3 py-2.5 -mx-1'
                                : 'hover:ring-1 hover:ring-slate-300/90 dark:hover:ring-slate-600 px-3 py-2.5 -mx-1 cursor-pointer'
                          }`}
                        >
                          {/* Insertion Drop Lines */}
                          {showBefore && (
                            <div className="pointer-events-none absolute -top-2.5 left-0 right-0 h-1 rounded-full bg-blue-500 z-20 flex items-center">
                              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 -ml-1 ring-2 ring-white" />
                            </div>
                          )}
                          {showAfter && (
                            <div className="pointer-events-none absolute -bottom-2.5 left-0 right-0 h-1 rounded-full bg-blue-500 z-20 flex items-center">
                              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 -ml-1 ring-2 ring-white" />
                            </div>
                          )}

                          {/* Drag Handle (visible on hover or selection, Fillout style) */}
                          <div
                            title="Drag to reorder"
                            className={`absolute left-0.5 top-1/2 -translate-y-1/2 p-0.5 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-700 transition-opacity ${
                              isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            <GripVertical className="w-4 h-4" />
                          </div>

                          <div className="pl-3.5">
                            {/* Inline Editable Label */}
                            {field.type !== 'consent' && (
                              <div className="flex items-center gap-1 mb-1">
                                <input
                                  type="text"
                                  value={field.label}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectField(field.id, 'basic');
                                  }}
                                  onChange={(e) => updateFieldLabel(field.id, e.target.value)}
                                  style={{
                                    color: design.textColor,
                                    fontSize:
                                      field.type === 'section'
                                        ? `${Math.max(16, design.bodySize + 3)}px`
                                        : `${Math.max(13, design.bodySize - 1)}px`,
                                    fontWeight: field.type === 'section' ? 600 : 500,
                                  }}
                                  className="flex-1 min-w-0 bg-transparent focus:outline-none focus:bg-blue-500/10 rounded px-1 -ml-1"
                                />
                                {field.required && field.type !== 'section' && (
                                  <span className="text-red-500 text-sm font-bold shrink-0">*</span>
                                )}
                              </div>
                            )}

                            {field.description && field.type !== 'consent' && field.type !== 'section' && (
                              <p
                                className="mb-1.5 text-xs leading-snug"
                                style={{ color: design.mutedTextColor }}
                              >
                                {field.description}
                              </p>
                            )}

                            {renderFieldPreview(field)}
                          </div>

                          {/* Floating Pill Toolbar on Selected Field (Fillout signature!) */}
                          {isSelected && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute -bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg"
                            >
                              <button
                                type="button"
                                title="Field settings"
                                aria-label="Field settings"
                                onClick={() => onSelectField(field.id, 'basic')}
                                className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Settings className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Branching logic"
                                aria-label="Branching logic"
                                onClick={() => onSelectField(field.id, 'logic')}
                                className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <GitBranch className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Duplicate field"
                                aria-label="Duplicate field"
                                onClick={() => onDuplicateField(field)}
                                className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Delete field"
                                aria-label="Delete field"
                                onClick={() => onDeleteField(field.id)}
                                className="p-1.5 rounded-full text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}

                  {/* End-of-page drop line when dragging over existing fields */}
                  {activeDrag && pageFields.length > 0 && dropIndicator?.kind === 'end' && (
                    <div className="col-span-full h-1 rounded-full bg-blue-500 my-1 flex items-center">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500 -ml-1 ring-2 ring-white" />
                    </div>
                  )}
                </div>

                {/* Form Action Buttons Preview */}
                <div className="flex items-center gap-3 pt-4">
                  {isMultiStep && activePageIndex > 0 && (
                    <span
                      style={{
                        borderColor: design.inputBorderColor,
                        color: design.textColor,
                        borderRadius: `${design.submitButtonRadius}px`,
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 border text-sm font-medium opacity-80"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </span>
                  )}
                  <span
                    style={{
                      backgroundColor: design.submitButtonColor,
                      color: design.submitButtonTextColor,
                      borderRadius: `${design.submitButtonRadius}px`,
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold shadow-sm"
                  >
                    {isMultiStep && activePageIndex < pageCount - 1
                      ? 'Continue'
                      : design.submitButtonText || 'Submit'}
                    {isMultiStep && activePageIndex < pageCount - 1 && (
                      <ArrowRight className="w-4 h-4" />
                    )}
                  </span>
                </div>

                {renderSmartActions('registration')}
              </div>
            )}

            {/* ================= CONFIRMATION / ENDING SCREEN ================= */}
            {activeScreen === 'confirmation' && (
              <div className="flex flex-col gap-4 py-6 items-center text-center">
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center"
                  style={{
                    backgroundColor: hexToRgba(design.accentColor, 0.14),
                    color: design.accentColor,
                  }}
                >
                  <Check className="w-6 h-6" />
                </div>
                <input
                  type="text"
                  value={confirmation.headline}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      confirmation: { ...confirmation, headline: e.target.value },
                    })
                  }
                  style={{
                    fontSize: `${design.headingSize}px`,
                    fontWeight: design.headingWeight,
                    color: design.textColor,
                  }}
                  className="w-full text-center bg-transparent focus:outline-none hover:bg-blue-500/5 focus:bg-blue-500/5 rounded px-2"
                />
                <textarea
                  rows={2}
                  value={confirmation.message}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      confirmation: { ...confirmation, message: e.target.value },
                    })
                  }
                  style={{
                    fontSize: `${design.bodySize}px`,
                    color: design.mutedTextColor,
                  }}
                  className="w-full text-center bg-transparent resize-none focus:outline-none hover:bg-blue-500/5 focus:bg-blue-500/5 rounded px-2"
                />
                {renderSmartActions('confirmation')}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Page Bar (Fillout-style!) */}
      <div className="h-12 px-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 min-w-0">
          <button
            type="button"
            onClick={onAddPage}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add page
          </button>

          {welcome.enabled && (
            <button
              type="button"
              onClick={() => onSelectScreen('welcome')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium shrink-0 whitespace-nowrap transition-colors ${
                activeScreen === 'welcome'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Welcome
            </button>
          )}

          {pageTitles.map((title, idx) => {
            const isActive = activeScreen === 'registration' && idx === activePageIndex;
            const isRenaming = renamingPage === idx;
            return (
              <div key={idx} className="relative shrink-0">
                <div
                  className={`inline-flex items-center gap-1 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  {isRenaming ? (
                    <input
                      type="text"
                      autoFocus
                      value={title}
                      onChange={(e) => onRenamePage(idx, e.target.value)}
                      onBlur={() => setRenamingPage(null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') setRenamingPage(null);
                      }}
                      className="w-28 px-2 py-1 rounded bg-white dark:bg-slate-900 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectScreen('registration');
                        onSelectPage(idx);
                      }}
                      className="pl-2.5 pr-1.5 py-1.5 whitespace-nowrap"
                    >
                      {title}
                    </button>
                  )}

                  {isActive && !isRenaming && (
                    <button
                      type="button"
                      aria-label={`Options for ${title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPageMenuOpen((v) => (v === idx ? null : idx));
                      }}
                      className="pr-1.5 pl-0.5 py-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {pageMenuOpen === idx && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute bottom-full left-0 mb-2 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1 z-40 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingPage(idx);
                        setPageMenuOpen(null);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Rename page
                    </button>
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onMovePage(idx, -1);
                          setPageMenuOpen(null);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Move left
                      </button>
                    )}
                    {idx < pageCount - 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          onMovePage(idx, 1);
                          setPageMenuOpen(null);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Move right
                      </button>
                    )}
                    {pageCount > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          onDeletePage(idx);
                          setPageMenuOpen(null);
                        }}
                        className="w-full px-3 py-1.5 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
                      >
                        Delete page
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => onSelectScreen('confirmation')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium shrink-0 whitespace-nowrap transition-colors ${
              activeScreen === 'confirmation'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            Ending
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenLogic}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium shrink-0 whitespace-nowrap transition-colors ${
            rightPanelMode === 'logic'
              ? 'border-slate-900 bg-slate-900 text-white dark:border-blue-600 dark:bg-blue-600'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          Logic
          {config.logicRules.length > 0 && (
            <span className="text-[10px] opacity-75 tabular-nums">({config.logicRules.length})</span>
          )}
        </button>
      </div>
    </main>
  );
}
