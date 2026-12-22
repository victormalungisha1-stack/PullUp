import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Heart,
  Mail,
  MessageCircle,
  Phone,
  Send,
  Star,
  Upload,
  Users,
} from 'lucide-react';
import type {
  FormConfig,
  FormField,
  SmartAction,
  SmartActionIcon,
  SmartActionPlacement,
} from '../types/pullup.ts';
import {
  computeFieldVisibilityAndRequirements,
  hexToRgba,
  validateAnswersForConfig,
  validateSmartActionUrl,
} from '../lib/validation.ts';

export function SmartActionIconGlyph({
  icon,
  className = 'w-4 h-4',
}: {
  icon: SmartActionIcon;
  className?: string;
}) {
  switch (icon) {
    case 'whatsapp':
      return <MessageCircle className={className} />;
    case 'telegram':
      return <Send className={className} />;
    case 'external-link':
      return <ExternalLink className={className} />;
    case 'download':
      return <Download className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'calendar':
      return <Calendar className={className} />;
    case 'phone':
      return <Phone className={className} />;
    case 'mail':
      return <Mail className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'credit-card':
      return <CreditCard className={className} />;
    case 'file-text':
      return <FileText className={className} />;
    case 'users':
      return <Users className={className} />;
    default:
      return null;
  }
}

type PublicSmartAction = Omit<SmartAction, 'internalName'> & { internalName?: string };

interface FormRendererProps {
  config: Omit<FormConfig, 'smartActions'> & { smartActions: PublicSmartAction[] };
  mode: 'preview' | 'public';
  forcedScreen?: 'welcome' | 'registration' | 'confirmation';
  forcedPageIndex?: number;
  previewDevice?: 'desktop' | 'tablet' | 'mobile';
  onSubmitAnswers?: (
    answers: Record<string, unknown>,
  ) => Promise<{ ok: boolean; responseId?: number; error?: string; fieldErrors?: Record<string, string> }>;
  onActionClick?: (actionId: string, placement: SmartActionPlacement) => void;
  submittedReceipt?: { responseId: number; submittedAt: string } | null;
}

export function FormRenderer({
  config,
  mode,
  forcedScreen,
  forcedPageIndex,
  previewDevice = 'desktop',
  onSubmitAnswers,
  onActionClick,
  submittedReceipt,
}: FormRendererProps) {
  const { design, welcome, confirmation, behavior, fields, logicRules } = config;

  const [activeScreen, setActiveScreen] = useState<'welcome' | 'registration' | 'confirmation'>(
    forcedScreen ?? (welcome.enabled ? 'welcome' : 'registration'),
  );
  const [pageIndex, setPageIndex] = useState(forcedPageIndex ?? 0);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{ responseId: number; submittedAt: string } | null>(
    submittedReceipt ?? null,
  );
  const [externalWarning, setExternalWarning] = useState<string | null>(null);

  useEffect(() => {
    if (forcedScreen) setActiveScreen(forcedScreen);
  }, [forcedScreen]);

  useEffect(() => {
    if (typeof forcedPageIndex === 'number') setPageIndex(forcedPageIndex);
  }, [forcedPageIndex]);

  useEffect(() => {
    if (submittedReceipt) {
      setReceipt(submittedReceipt);
      setActiveScreen('confirmation');
    }
  }, [submittedReceipt]);

  // Respect prefers-reduced-motion before firing optional confetti
  const fireConfettiIfEnabled = () => {
    if (!design.completionConfetti || mode === 'preview') return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    try {
      confetti({
        particleCount: 65,
        spread: 60,
        origin: { y: 0.65 },
        colors: [design.accentColor, '#FFFFFF', '#60A5FA'],
      });
    } catch {
      // Non-critical visual enhancement
    }
  };

  const currentScreen = forcedScreen ?? activeScreen;

  const totalPages = useMemo(() => {
    if (behavior.layoutMode !== 'multistep') return 1;
    const maxFieldPage = fields.reduce((max, f) => Math.max(max, f.pageIndex || 0), 0);
    return Math.max(1, maxFieldPage + 1);
  }, [behavior.layoutMode, fields]);

  const effectivePageIndex = Math.min(Math.max(0, forcedPageIndex ?? pageIndex), totalPages - 1);

  const { visibleIds, requiredIds, jumpToPage } = useMemo(
    () => computeFieldVisibilityAndRequirements(fields, logicRules || [], answers),
    [fields, logicRules, answers],
  );

  const pageFields = useMemo(() => {
    return fields.filter((f) => {
      if (!visibleIds.has(f.id)) return false;
      if (behavior.layoutMode === 'multistep') {
        return (f.pageIndex || 0) === effectivePageIndex;
      }
      return true;
    });
  }, [fields, visibleIds, behavior.layoutMode, effectivePageIndex]);

  const getActionsForPlacement = (
    placement: SmartActionPlacement,
    position?: 'top' | 'bottom',
  ): PublicSmartAction[] => {
    if (config.hideAllSmartActions) return [];
    return (config.smartActions || [])
      .filter((a) => {
        if (!a.enabled) return false;
        if (!a.placements.includes(placement)) return false;
        if (placement === 'registration' && behavior.layoutMode === 'multistep') {
          if (Array.isArray(a.registrationPages) && a.registrationPages.length > 0) {
            if (!a.registrationPages.includes(effectivePageIndex)) return false;
          }
        }
        if (position && placement === 'registration') {
          const actPos = a.registrationPosition ?? 'bottom';
          if (actPos !== position) return false;
        }
        // In public mode never render broken/invalid destinations
        if (mode === 'public' && !validateSmartActionUrl(a.destination).valid) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.order - b.order);
  };

  const renderSmartActionButtons = (
    actions: PublicSmartAction[],
    placement: SmartActionPlacement,
  ) => {
    if (actions.length === 0) return null;

    const groups = {
      left: actions.filter((a) => a.alignment === 'left'),
      center: actions.filter((a) => a.alignment === 'center' || !a.alignment),
      right: actions.filter((a) => a.alignment === 'right'),
    };

    const renderBtn = (action: PublicSmartAction) => {
      const check = validateSmartActionUrl(action.destination);
      const isFilled = action.style === 'filled' || action.style === 'theme';
      const isOutline = action.style === 'outline';
      const isText = action.style === 'text';

      const bgColor = isFilled
        ? action.style === 'theme'
          ? design.accentColor
          : action.backgroundColor
        : 'transparent';
      const txtColor = isFilled
        ? action.textColor
        : action.textColor || design.accentColor;
      const borderColor = isOutline
        ? action.backgroundColor || design.accentColor
        : 'transparent';

      const hoverClass =
        action.hoverEffect === 'lift'
          ? 'hover:-translate-y-0.5'
          : action.hoverEffect === 'scale'
            ? 'hover:scale-[1.02]'
            : action.hoverEffect === 'glow'
              ? 'hover:brightness-110'
              : 'hover:opacity-90';

      const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
        // NEVER submit form, clear answers, or trigger validation
        e.stopPropagation();

        if (mode === 'preview' || !check.valid) {
          e.preventDefault();
          if (mode === 'preview') {
            setExternalWarning(
              check.valid
                ? `Preview: opens ${check.normalizedUrl} (${action.openInNewTab ? 'new tab' : 'same tab'})`
                : `Invalid link: ${check.error}`,
            );
            setTimeout(() => setExternalWarning(null), 3200);
          }
          return;
        }

        if (action.analyticsEnabled && onActionClick) {
          onActionClick(action.id, placement);
        }
      };

      const targetAttr = mode === 'public' && action.openInNewTab ? '_blank' : undefined;
      const relAttr = targetAttr ? 'noopener noreferrer' : undefined;

      return (
        <div
          key={action.id}
          className={action.fullWidth ? 'w-full' : 'inline-flex flex-col'}
        >
          <a
            href={check.valid ? check.normalizedUrl : '#'}
            target={targetAttr}
            rel={relAttr}
            onClick={handleClick}
            data-smart-action-id={action.id}
            style={{
              backgroundColor: bgColor,
              color: txtColor,
              borderColor,
              borderWidth: isOutline ? '1.5px' : '0px',
              borderStyle: isOutline ? 'solid' : 'none',
              borderRadius: `${action.borderRadius}px`,
              paddingLeft: isText ? '4px' : `${action.paddingX}px`,
              paddingRight: isText ? '4px' : `${action.paddingX}px`,
              paddingTop: isText ? '4px' : `${action.paddingY}px`,
              paddingBottom: isText ? '4px' : `${action.paddingY}px`,
              fontSize: `${action.fontSize}px`,
              fontWeight: action.fontWeight,
              fontFamily: `"${design.fontFamily}", sans-serif`,
              textDecoration: isText ? 'underline' : 'none',
              transitionDuration: '180ms',
            }}
            className={`inline-flex items-center justify-center gap-2 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 whitespace-nowrap ${
              action.fullWidth ? 'w-full' : ''
            } ${hoverClass}`}
          >
            {action.icon !== 'none' && (
              <SmartActionIconGlyph icon={action.icon} className="w-4 h-4 shrink-0" />
            )}
            <span>{action.label || 'Action Button'}</span>
            {check.isExternal && action.icon === 'none' && (
              <ExternalLink className="w-3.5 h-3.5 opacity-70 shrink-0" />
            )}
          </a>
          {action.helperNote && (
            <span
              className="mt-1 text-xs"
              style={{ color: design.mutedTextColor, textAlign: action.alignment }}
            >
              {action.helperNote}
            </span>
          )}
          {mode === 'preview' && !check.valid && (
            <span className="mt-1 text-xs text-amber-600 font-medium">
              Needs valid https:// link before publish
            </span>
          )}
        </div>
      );
    };

    return (
      <div className="flex flex-col gap-2.5 w-full">
        {(['left', 'center', 'right'] as const).map((align) => {
          const list = groups[align];
          if (list.length === 0) return null;
          const justifyClass =
            align === 'left' ? 'justify-start' : align === 'right' ? 'justify-end' : 'justify-center';
          return (
            <div key={align} className={`flex flex-wrap items-center gap-2.5 ${justifyClass}`}>
              {list.map(renderBtn)}
            </div>
          );
        })}
      </div>
    );
  };

  const updateAnswer = (fieldId: string, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
    if (fieldErrors[fieldId]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      });
    }
  };

  const validateCurrentStep = (): boolean => {
    const stepConfig = { ...config, fields: pageFields, logicRules: logicRules || [] } as FormConfig;
    const errs = validateAnswersForConfig(stepConfig, answers);
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNextPage = () => {
    if (!validateCurrentStep()) return;
    if (jumpToPage !== null && jumpToPage >= 0 && jumpToPage < totalPages && jumpToPage !== effectivePageIndex) {
      setPageIndex(jumpToPage);
    } else {
      setPageIndex((p) => Math.min(totalPages - 1, p + 1));
    }
    setSubmitError(null);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const allErrs = validateAnswersForConfig(config as FormConfig, answers);
    if (Object.keys(allErrs).length > 0) {
      setFieldErrors(allErrs);
      // Jump to first step with error if multi-step
      if (behavior.layoutMode === 'multistep') {
        const firstErrField = fields.find((f) => allErrs[f.id]);
        if (firstErrField) setPageIndex(firstErrField.pageIndex || 0);
      }
      return;
    }

    if (mode === 'preview' || !onSubmitAnswers) {
      setExternalWarning('Preview mode: validation passed. Publish to collect live responses.');
      setTimeout(() => setExternalWarning(null), 3200);
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSubmitAnswers(answers);
      if (!res.ok) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        setSubmitError(res.error || 'We could not save your response. Please try again.');
        return; // DO NOT show confirmation screen on failure!
      }
      setReceipt({
        responseId: res.responseId ?? 0,
        submittedAt: new Date().toISOString(),
      });
      setActiveScreen('confirmation');
      fireConfettiIfEnabled();
      if (confirmation.redirectUrl && validateSmartActionUrl(confirmation.redirectUrl).valid) {
        const delayMs = Math.max(2, confirmation.redirectDelaySeconds || 4) * 1000;
        setTimeout(() => {
          window.location.assign(confirmation.redirectUrl);
        }, delayMs);
      }
    } catch {
      setSubmitError('Network error while saving your response. Your answers are still here — please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  // Visual styles from DesignSettings
  const inputRadius =
    design.inputShape === 'pill' ? '9999px' : design.inputShape === 'square' ? '4px' : '10px';
  const cardBgRgba = hexToRgba(design.cardBackgroundColor, design.cardOpacity / 100);
  const overlayBgRgba = hexToRgba(design.overlayColor, design.overlayDarkness / 100);
  const shadowAlpha = (design.cardShadowIntensity / 100) * 0.42;
  const cardShadow =
    design.cardShadowIntensity > 0
      ? `0 24px 60px -16px rgba(2, 6, 23, ${shadowAlpha.toFixed(2)}), 0 4px 16px -4px rgba(2, 6, 23, ${(
          shadowAlpha * 0.45
        ).toFixed(2)})`
      : 'none';

  const cardAnimation =
    design.animationStyle === 'none'
      ? undefined
      : design.animationStyle === 'fade'
        ? `pullupFadeIn ${design.animationDuration}ms cubic-bezier(0.16, 1, 0.3, 1)`
        : design.animationStyle === 'scale'
          ? `pullupScaleIn ${design.animationDuration}ms cubic-bezier(0.16, 1, 0.3, 1)`
          : `pullupFadeUp ${design.animationDuration}ms cubic-bezier(0.16, 1, 0.3, 1)`;

  const bgStyle: React.CSSProperties =
    design.backgroundType === 'gradient'
      ? {
          backgroundImage: `linear-gradient(${design.backgroundGradientAngle}deg, ${design.backgroundGradientFrom}, ${design.backgroundGradientTo})`,
        }
      : {
          backgroundColor: design.backgroundColor,
        };

  const renderField = (field: FormField) => {
    if (field.type === 'section') {
      return (
        <div
          key={field.id}
          className="col-span-full pt-4 pb-2 border-b"
          style={{ borderColor: hexToRgba(design.textColor, 0.12) }}
        >
          <h3
            style={{
              fontSize: `${Math.max(16, design.bodySize + 3)}px`,
              fontWeight: 600,
              color: design.textColor,
            }}
          >
            {field.label}
          </h3>
          {field.description && (
            <p className="mt-1 text-sm" style={{ color: design.mutedTextColor }}>
              {field.description}
            </p>
          )}
        </div>
      );
    }

    const isRequired = requiredIds.has(field.id);
    const err = fieldErrors[field.id];
    const val = answers[field.id];
    const isHalf = field.width === 'half' && previewDevice !== 'mobile';

    const commonInputStyle: React.CSSProperties = {
      backgroundColor: design.inputBackgroundColor,
      borderColor: err ? '#DC2626' : design.inputBorderColor,
      color: design.textColor,
      borderRadius: inputRadius,
      fontSize: `${design.bodySize}px`,
      lineHeight: design.lineHeight,
    };

    const labelEl = (
      <label
        htmlFor={`inp_${field.id}`}
        className="block font-medium mb-1.5"
        style={{ color: design.textColor, fontSize: `${Math.max(13, design.bodySize - 1)}px` }}
      >
        {field.label}
        {isRequired && <span className="text-red-500 ml-1" aria-hidden="true">*</span>}
      </label>
    );

    return (
      <div
        key={field.id}
        className={isHalf ? 'col-span-1' : 'col-span-full'}
      >
        {field.type !== 'consent' && labelEl}
        {field.description && field.type !== 'consent' && (
          <p
            className="mb-2 leading-snug"
            style={{ color: design.mutedTextColor, fontSize: `${Math.max(12, design.bodySize - 2.5)}px` }}
          >
            {field.description}
          </p>
        )}

        {(field.type === 'short_text' ||
          field.type === 'email' ||
          field.type === 'phone' ||
          field.type === 'location' ||
          field.type === 'date' ||
          field.type === 'time' ||
          field.type === 'number') && (
          <input
            id={`inp_${field.id}`}
            type={
              field.type === 'email'
                ? 'email'
                : field.type === 'phone'
                  ? 'tel'
                  : field.type === 'date'
                    ? 'date'
                    : field.type === 'time'
                      ? 'time'
                      : field.type === 'number'
                        ? 'number'
                        : 'text'
            }
            placeholder={field.placeholder || ''}
            value={typeof val === 'string' || typeof val === 'number' ? String(val) : ''}
            onChange={(e) => updateAnswer(field.id, e.target.value)}
            min={field.validation?.min}
            max={field.validation?.max}
            style={commonInputStyle}
            className="w-full px-3.5 py-2.5 border transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        )}

        {field.type === 'long_text' && (
          <textarea
            id={`inp_${field.id}`}
            rows={4}
            placeholder={field.placeholder || ''}
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => updateAnswer(field.id, e.target.value)}
            style={{ ...commonInputStyle, borderRadius: design.inputShape === 'pill' ? '16px' : inputRadius }}
            className="w-full px-3.5 py-2.5 border transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-y"
          />
        )}

        {field.type === 'dropdown' && (
          <select
            id={`inp_${field.id}`}
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => updateAnswer(field.id, e.target.value)}
            style={commonInputStyle}
            className="w-full px-3.5 py-2.5 border transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            <option value="">{field.placeholder || 'Select an option...'}</option>
            {(field.options || []).map((opt) => (
              <option key={opt.id} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {field.type === 'multiple_choice' && (
          <div className="flex flex-col gap-2">
            {(field.options || []).map((opt) => {
              const selected = val === opt.value;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateAnswer(field.id, opt.value)}
                  style={{
                    borderRadius: inputRadius,
                    borderColor: selected ? design.accentColor : design.inputBorderColor,
                    backgroundColor: selected
                      ? hexToRgba(design.accentColor, 0.08)
                      : design.inputBackgroundColor,
                    color: design.textColor,
                  }}
                  className="flex items-center gap-3 px-3.5 py-2.5 border text-left transition-colors focus-visible:outline-2 focus-visible:outline-blue-500"
                >
                  <span
                    className="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0"
                    style={{
                      borderColor: selected ? design.accentColor : design.mutedTextColor,
                    }}
                  >
                    {selected && (
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: design.accentColor }}
                      />
                    )}
                  </span>
                  <span style={{ fontSize: `${design.bodySize}px` }}>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {field.type === 'checkboxes' && (
          <div className="flex flex-col gap-2">
            {(field.options || []).map((opt) => {
              const current = Array.isArray(val) ? (val as string[]) : [];
              const checked = current.includes(opt.value);
              const toggle = () => {
                const next = checked
                  ? current.filter((x) => x !== opt.value)
                  : [...current, opt.value];
                updateAnswer(field.id, next);
              };
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={toggle}
                  style={{
                    borderRadius: inputRadius,
                    borderColor: checked ? design.accentColor : design.inputBorderColor,
                    backgroundColor: checked
                      ? hexToRgba(design.accentColor, 0.08)
                      : design.inputBackgroundColor,
                    color: design.textColor,
                  }}
                  className="flex items-center gap-3 px-3.5 py-2.5 border text-left transition-colors focus-visible:outline-2 focus-visible:outline-blue-500"
                >
                  <span
                    className="w-4 h-4 rounded flex items-center justify-center shrink-0 border"
                    style={{
                      backgroundColor: checked ? design.accentColor : 'transparent',
                      borderColor: checked ? design.accentColor : design.mutedTextColor,
                    }}
                  >
                    {checked && <Check className="w-3 h-3 text-white" />}
                  </span>
                  <span style={{ fontSize: `${design.bodySize}px` }}>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {field.type === 'image_choice' && (
          <div className="grid grid-cols-2 gap-3">
            {(field.options || []).map((opt) => {
              const selected = val === opt.value;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateAnswer(field.id, opt.value)}
                  style={{
                    borderRadius: inputRadius,
                    borderColor: selected ? design.accentColor : design.inputBorderColor,
                    backgroundColor: design.inputBackgroundColor,
                    color: design.textColor,
                  }}
                  className="overflow-hidden border-2 text-left transition-all"
                >
                  {opt.imageUrl ? (
                    <img
                      src={opt.imageUrl}
                      alt={opt.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-20 flex items-center justify-center text-xs"
                      style={{
                        backgroundColor: hexToRgba(design.accentColor, 0.12),
                        color: design.accentColor,
                      }}
                    >
                      {opt.label}
                    </div>
                  )}
                  <div className="px-3 py-2 text-sm font-medium flex items-center justify-between">
                    <span>{opt.label}</span>
                    {selected && <Check className="w-4 h-4" style={{ color: design.accentColor }} />}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {field.type === 'slider' && (
          <div className="py-2">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs" style={{ color: design.mutedTextColor }}>
                Min: {field.validation?.min ?? 1}
              </span>
              <span
                className="font-mono tabular-nums text-sm font-semibold"
                style={{ color: design.accentColor }}
              >
                {typeof val === 'number' || typeof val === 'string'
                  ? val
                  : field.validation?.min ?? 5}
              </span>
              <span className="text-xs" style={{ color: design.mutedTextColor }}>
                Max: {field.validation?.max ?? 10}
              </span>
            </div>
            <input
              id={`inp_${field.id}`}
              type="range"
              min={field.validation?.min ?? 1}
              max={field.validation?.max ?? 10}
              step={field.validation?.step ?? 1}
              value={val !== undefined ? Number(val) : Math.round(((field.validation?.min ?? 1) + (field.validation?.max ?? 10)) / 2)}
              onChange={(e) => updateAnswer(field.id, Number(e.target.value))}
              className="w-full studio-slider bg-slate-300/60"
            />
          </div>
        )}

        {field.type === 'rating' && (
          <div className="flex items-center gap-2 py-1">
            {[1, 2, 3, 4, 5].map((star) => {
              const active = Number(val || 0) >= star;
              return (
                <button
                  key={star}
                  type="button"
                  aria-label={`Rate ${star} out of 5`}
                  onClick={() => updateAnswer(field.id, star)}
                  className="p-1.5 rounded-lg transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-blue-500"
                >
                  <Star
                    className="w-7 h-7 transition-colors"
                    fill={active ? design.accentColor : 'transparent'}
                    color={active ? design.accentColor : design.mutedTextColor}
                  />
                </button>
              );
            })}
            {Number(val || 0) > 0 && (
              <span className="ml-2 text-sm tabular-nums" style={{ color: design.mutedTextColor }}>
                {String(val)} / 5
              </span>
            )}
          </div>
        )}

        {field.type === 'file_upload' && (
          <label
            style={{
              borderRadius: inputRadius,
              borderColor: design.inputBorderColor,
              backgroundColor: hexToRgba(design.accentColor, 0.04),
              color: design.textColor,
            }}
            className="flex flex-col items-center justify-center gap-1.5 px-4 py-6 border border-dashed cursor-pointer text-center"
          >
            <Upload className="w-5 h-5 opacity-70" />
            <span className="text-sm font-medium">
              {typeof val === 'string' && val ? val : 'Choose a file to attach'}
            </span>
            <span className="text-xs" style={{ color: design.mutedTextColor }}>
              {field.validation?.allowedFileTypes || 'PDF, PNG, or JPG'} · Max {field.validation?.maxFileSizeMb || 5} MB
            </span>
            <input
              type="file"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) updateAnswer(field.id, file.name);
              }}
            />
          </label>
        )}

        {field.type === 'consent' && (
          <label className="flex items-start gap-3 cursor-pointer pt-1">
            <input
              id={`inp_${field.id}`}
              type="checkbox"
              checked={val === true}
              onChange={(e) => updateAnswer(field.id, e.target.checked)}
              className="mt-1 w-4 h-4 rounded accent-blue-700 shrink-0"
            />
            <span
              style={{
                color: design.textColor,
                fontSize: `${Math.max(13, design.bodySize - 1)}px`,
                lineHeight: design.lineHeight,
              }}
            >
              {field.label}
              {isRequired && <span className="text-red-500 ml-1">*</span>}
            </span>
          </label>
        )}

        {err && (
          <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
            {err}
          </p>
        )}
      </div>
    );
  };

  const welcomeActions = getActionsForPlacement('welcome');
  const regTopActions = getActionsForPlacement('registration', 'top');
  const regBottomActions = getActionsForPlacement('registration', 'bottom');
  const confirmActions = getActionsForPlacement('confirmation');

  const btnSizePadding =
    design.submitButtonSize === 'sm'
      ? 'px-4 py-2 text-sm'
      : design.submitButtonSize === 'lg'
        ? 'px-6 py-3.5 text-base'
        : 'px-5 py-2.5 text-sm';

  return (
    <div
      className={`relative w-full flex-1 flex flex-col items-center py-8 px-4 sm:px-6 ${
        mode === 'public' ? 'min-h-[100dvh]' : 'min-h-full'
      }`}
      style={{
        ...bgStyle,
        fontFamily: `"${design.fontFamily}", sans-serif`,
      }}
    >
      {/* Clipped background layer container so blur/glow never breaks scrolling */}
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

        {/* Measured contrast overlay scrim */}
        <div
          className="absolute inset-0"
          style={{ backgroundColor: overlayBgRgba }}
        />

        {/* Optional subtle floating accent */}
        {design.floatingAccent && (
          <div
            className="absolute top-12 right-12 w-48 h-48 rounded-full opacity-20 blur-3xl"
            style={{
              backgroundColor: design.accentColor,
              animation: 'pullupFloat 7s ease-in-out infinite',
            }}
          />
        )}
      </div>

      {/* Preview helper notice */}
      {externalWarning && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs shadow-lg border border-slate-700 max-w-md text-center">
          {externalWarning}
        </div>
      )}

      {/* Main Form Card — my-auto centers short forms safely without clipping tall forms */}
      <div
        className="relative z-10 w-full my-auto shrink-0 transition-all"
        style={{
          maxWidth: `${previewDevice === 'mobile' ? 375 : previewDevice === 'tablet' ? 600 : design.cardMaxWidth}px`,
          backgroundColor: cardBgRgba,
          borderRadius: `${design.cardRadius}px`,
          borderWidth: `${design.cardBorderWidth}px`,
          borderStyle: design.cardBorderWidth > 0 ? 'solid' : 'none',
          borderColor: design.cardBorderColor,
          boxShadow: cardShadow,
          backdropFilter: design.cardGlassEffect ? 'blur(18px)' : undefined,
          WebkitBackdropFilter: design.cardGlassEffect ? 'blur(18px)' : undefined,
          overflow: 'hidden',
          animation: cardAnimation,
        }}
      >
        {/* Optional Welcome cover image */}
        {currentScreen === 'welcome' && welcome.showCoverImage && welcome.coverImageUrl && (
          <div className="w-full h-44 sm:h-52 relative overflow-hidden">
            <img
              src={welcome.coverImageUrl}
              alt={welcome.headline}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
          </div>
        )}

        <div
          style={{
            padding: `${previewDevice === 'mobile' ? Math.min(24, design.cardPadding) : design.cardPadding}px`,
            textAlign: design.textAlign,
            letterSpacing: `${design.letterSpacing}em`,
            lineHeight: design.lineHeight,
          }}
        >
          {/* Organisation header */}
          <div
            className={`flex items-center gap-3 mb-5 ${
              design.textAlign === 'center' ? 'justify-center' : 'justify-start'
            }`}
          >
            {design.logoUrl ? (
              <img
                src={design.logoUrl}
                alt={design.organizationName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-cover border border-slate-200/40"
              />
            ) : null}
            {design.organizationName && (
              <span
                className="text-xs font-semibold tracking-wide"
                style={{ color: design.mutedTextColor }}
              >
                {design.organizationName}
              </span>
            )}
          </div>

          {/* ================= WELCOME SCREEN ================= */}
          {currentScreen === 'welcome' && (
            <div className="flex flex-col gap-5">
              {welcome.eyebrow && (
                <p
                  className="text-xs font-medium"
                  style={{ color: design.accentColor }}
                >
                  {welcome.eyebrow}
                </p>
              )}
              <h1
                style={{
                  fontSize: `${design.headingSize}px`,
                  fontWeight: design.headingWeight,
                  color: design.textColor,
                  lineHeight: 1.15,
                  textWrap: 'balance',
                }}
              >
                {welcome.headline || config.title}
              </h1>
              <p
                style={{
                  fontSize: `${design.bodySize}px`,
                  color: design.mutedTextColor,
                }}
              >
                {welcome.description || config.description}
              </p>

              <div
                className={`flex flex-col gap-3 pt-2 ${
                  design.textAlign === 'center' ? 'items-center' : 'items-stretch'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveScreen('registration')}
                  style={{
                    backgroundColor: design.submitButtonColor,
                    color: design.submitButtonTextColor,
                    borderRadius: `${design.submitButtonRadius}px`,
                  }}
                  className={`inline-flex items-center justify-center gap-2 font-semibold transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${btnSizePadding} ${
                    design.submitButtonFullWidth ? 'w-full' : 'self-start'
                  }`}
                >
                  <span>{welcome.buttonText || 'Get Started'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                {welcomeActions.length > 0 && (
                  <div className="pt-1 w-full">
                    {renderSmartActionButtons(welcomeActions, 'welcome')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= REGISTRATION SCREEN ================= */}
          {currentScreen === 'registration' && (
            <form onSubmit={handleFormSubmit} noValidate className="flex flex-col gap-5">
              <div>
                <h1
                  style={{
                    fontSize: `${Math.max(20, design.headingSize - 2)}px`,
                    fontWeight: design.headingWeight,
                    color: design.textColor,
                    lineHeight: 1.2,
                    textWrap: 'balance',
                  }}
                >
                  {config.title}
                </h1>
                {config.description && (
                  <p
                    className="mt-1.5"
                    style={{
                      fontSize: `${Math.max(13, design.bodySize - 1)}px`,
                      color: design.mutedTextColor,
                    }}
                  >
                    {config.description}
                  </p>
                )}
              </div>

              {behavior.layoutMode === 'multistep' && behavior.showProgressBar && totalPages > 1 && (
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5" style={{ color: design.mutedTextColor }}>
                    <span>
                      {behavior.pageTitles?.[effectivePageIndex] || `Step ${effectivePageIndex + 1}`}
                    </span>
                    <span className="tabular-nums font-mono">
                      {effectivePageIndex + 1} / {totalPages}
                    </span>
                  </div>
                  <div
                    className="w-full h-1.5 rounded-full overflow-hidden"
                    style={{ backgroundColor: hexToRgba(design.textColor, 0.1) }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${((effectivePageIndex + 1) / totalPages) * 100}%`,
                        backgroundColor: design.accentColor,
                      }}
                    />
                  </div>
                </div>
              )}

              {regTopActions.length > 0 && (
                <div className="pb-1">
                  {renderSmartActionButtons(regTopActions, 'registration')}
                </div>
              )}

              <div
                className="grid grid-cols-2"
                style={{
                  columnGap: '16px',
                  rowGap: `${design.inputSpacing}px`,
                  textAlign: 'left',
                }}
              >
                {pageFields.map(renderField)}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm"
                >
                  {submitError}
                </div>
              )}

              {/* Navigation & Submit Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {behavior.layoutMode === 'multistep' && effectivePageIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                    style={{
                      borderColor: design.inputBorderColor,
                      color: design.textColor,
                      borderRadius: `${design.submitButtonRadius}px`,
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 border text-sm font-medium hover:opacity-80 transition-opacity"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                )}

                {behavior.layoutMode === 'multistep' && effectivePageIndex < totalPages - 1 ? (
                  <button
                    type="button"
                    onClick={handleNextPage}
                    style={{
                      backgroundColor: design.submitButtonColor,
                      color: design.submitButtonTextColor,
                      borderRadius: `${design.submitButtonRadius}px`,
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-2 font-semibold transition-opacity hover:opacity-90 ${btnSizePadding}`}
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{
                      backgroundColor: design.submitButtonColor,
                      color: design.submitButtonTextColor,
                      borderRadius: `${design.submitButtonRadius}px`,
                    }}
                    className={`${
                      design.submitButtonFullWidth || (behavior.layoutMode === 'multistep' && effectivePageIndex > 0)
                        ? 'flex-1'
                        : ''
                    } inline-flex items-center justify-center gap-2 font-semibold transition-opacity hover:opacity-90 disabled:opacity-60 ${btnSizePadding}`}
                  >
                    <span>{submitting ? 'Saving response...' : design.submitButtonText || 'Submit'}</span>
                  </button>
                )}
              </div>

              {regBottomActions.length > 0 && (
                <div className="pt-2 border-t" style={{ borderColor: hexToRgba(design.textColor, 0.08) }}>
                  {renderSmartActionButtons(regBottomActions, 'registration')}
                </div>
              )}

              {behavior.showPrivacyNotice && behavior.privacyNoticeText && (
                <p
                  className="text-xs leading-relaxed pt-1"
                  style={{ color: design.mutedTextColor }}
                >
                  {behavior.privacyNoticeText}
                </p>
              )}
            </form>
          )}

          {/* ================= CONFIRMATION SCREEN ================= */}
          {currentScreen === 'confirmation' && (
            <div className="flex flex-col gap-5 py-2">
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center ${
                  design.textAlign === 'center' ? 'mx-auto' : ''
                }`}
                style={{
                  backgroundColor: hexToRgba(design.accentColor, 0.12),
                  color: design.accentColor,
                }}
              >
                <Check className="w-6 h-6" />
              </div>

              <h1
                style={{
                  fontSize: `${design.headingSize}px`,
                  fontWeight: design.headingWeight,
                  color: design.textColor,
                  lineHeight: 1.15,
                  textWrap: 'balance',
                }}
              >
                {confirmation.headline}
              </h1>

              <p
                style={{
                  fontSize: `${design.bodySize}px`,
                  color: design.mutedTextColor,
                }}
              >
                {confirmation.message}
              </p>

              {confirmation.showSubmissionId && (receipt?.responseId || mode === 'preview') && (
                <p
                  className="text-xs font-mono tabular-nums"
                  style={{ color: design.mutedTextColor }}
                >
                  Reference ID: #{receipt?.responseId || 1042}
                </p>
              )}

              {confirmActions.length > 0 && (
                <div className="pt-2">
                  {renderSmartActionButtons(confirmActions, 'confirmation')}
                </div>
              )}

              {confirmation.showRestartButton && (
                <button
                  type="button"
                  onClick={() => {
                    setAnswers({});
                    setFieldErrors({});
                    setReceipt(null);
                    setPageIndex(0);
                    setActiveScreen(welcome.enabled ? 'welcome' : 'registration');
                  }}
                  style={{ color: design.accentColor }}
                  className={`text-sm font-medium underline underline-offset-4 mt-1 ${
                    design.textAlign === 'center' ? 'self-center' : 'self-start'
                  }`}
                >
                  Submit another response
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
