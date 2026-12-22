import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Eye,
  Home,
  Redo2,
  RotateCcw,
  Undo2,
  Settings,
  X,
} from 'lucide-react';
import type {
  BrandKitRecord,
  FieldType,
  FormConfig,
  FormField,
  FormRecord,
  FormStatus,
  FormVersionRecord,
  SmartActionPlacement,
} from '../types/pullup.ts';
import { authFetch } from '../lib/firebase.ts';
import { buildNewField } from '../lib/fieldCatalog.ts';
import { FormRenderer } from './FormRenderer.tsx';
import { FieldPalette } from './FieldPalette.tsx';
import { InteractiveFormCanvas, type DragPayload } from './InteractiveFormCanvas.tsx';
import { FieldInspector, LogicInspector, ToggleSwitch } from './FieldInspector.tsx';
import { DesignStudioPanel } from './DesignStudioPanel.tsx';
import { SmartActionsPanel } from './SmartActionsPanel.tsx';
import { ImageUploadField } from './ImageUploadField.tsx';

interface CreatorStudioProps {
  formId: number;
  workspaceId: number;
  brandKits: BrandKitRecord[];
  onBack: () => void;
  onOpenResponses: (form: FormRecord) => void;
  onOpenShare: (form: FormRecord) => void;
  onBrandKitSaved: () => void;
}

type RightPanelMode = 'none' | 'field' | 'theme' | 'logic' | 'settings' | 'actions';

function normalizePageTitles(existing: string[] | undefined, count: number): string[] {
  return Array.from({ length: count }, (_, i) => existing?.[i] ?? `Page ${i + 1}`);
}

export function CreatorStudio({
  formId,
  workspaceId,
  brandKits,
  onBack,
  onOpenResponses,
  onOpenShare,
  onBrandKitSaved,
}: CreatorStudioProps) {
  const [form, setForm] = useState<FormRecord | null>(null);
  const [config, setConfig] = useState<FormConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [studioMode, setStudioMode] = useState<'easy' | 'advanced'>('easy');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [activeScreen, setActiveScreen] = useState<SmartActionPlacement>('registration');
  const [activePageIndex, setActivePageIndex] = useState(0);

  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [inspectorSection, setInspectorSection] = useState<'basic' | 'logic'>('basic');
  const [rightPanelMode, setRightPanelMode] = useState<RightPanelMode>('none');
  const [externalDrag, setExternalDrag] = useState<DragPayload | null>(null);

  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty' | 'error'>('saved');
  const [publishing, setPublishing] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [showVersions, setShowVersions] = useState(false);
  const [versions, setVersions] = useState<FormVersionRecord[]>([]);
  const [showFullPreview, setShowFullPreview] = useState(false);
  const [fullPreviewScreen, setFullPreviewScreen] = useState<SmartActionPlacement | 'interactive'>(
    'interactive',
  );
  const [fullPreviewKey, setFullPreviewKey] = useState(0);

  const [responseLimitInput, setResponseLimitInput] = useState('');
  const [deadlineInput, setDeadlineInput] = useState('');

  const undoStack = useRef<FormConfig[]>([]);
  const redoStack = useRef<FormConfig[]>([]);
  const saveTimer = useRef<number | null>(null);
  const lastSavedRef = useRef<string>('');

  const showNotice = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    if (type === 'success') {
      setTimeout(() => setBanner((b) => (b?.text === text ? null : b)), 3500);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await authFetch(`/api/forms/${formId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load form.');
        if (!active) return;
        const record: FormRecord = data.form;
        setForm(record);
        setConfig(record.draftConfig);
        setResponseLimitInput(record.responseLimit ? String(record.responseLimit) : '');
        setDeadlineInput(record.deadlineAt ? record.deadlineAt.slice(0, 16) : '');
        lastSavedRef.current = JSON.stringify(record.draftConfig);
        setActiveScreen('registration');
        setActivePageIndex(0);
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : 'Unable to open form.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [formId]);

  const persistDraft = useCallback(
    async (configToSave: FormConfig, extraMeta?: Record<string, unknown>) => {
      setSaveState('saving');
      try {
        const res = await authFetch(`/api/forms/${formId}`, {
          method: 'PATCH',
          body: JSON.stringify({ draftConfig: configToSave, ...extraMeta }),
        });
        const data = await res.json();
        if (!res.ok) {
          setSaveState('error');
          showNotice('error', data.error || 'Failed to save draft.');
          return;
        }
        setForm(data.form);
        lastSavedRef.current = JSON.stringify(configToSave);
        setSaveState('saved');
      } catch {
        setSaveState('error');
        showNotice('error', 'Network error while autosaving draft.');
      }
    },
    [formId],
  );

  useEffect(() => {
    if (!config || loading) return;
    const serialized = JSON.stringify(config);
    if (serialized === lastSavedRef.current) return;
    setSaveState('dirty');
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void persistDraft(config);
    }, 1000);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [config, loading, persistDraft]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showFullPreview) setShowFullPreview(false);
        else if (showVersions) setShowVersions(false);
        else if (rightPanelMode === 'field') {
          setSelectedFieldId(null);
          setRightPanelMode('none');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showFullPreview, showVersions, rightPanelMode]);

  const updateConfig = useCallback((next: FormConfig) => {
    setConfig((prev) => {
      if (prev) {
        undoStack.current = [...undoStack.current.slice(-39), prev];
        redoStack.current = [];
      }
      return next;
    });
  }, []);

  const handleUndo = () => {
    if (undoStack.current.length === 0 || !config) return;
    const prev = undoStack.current.pop()!;
    redoStack.current.push(config);
    setConfig(prev);
  };

  const handleRedo = () => {
    if (redoStack.current.length === 0 || !config) return;
    const next = redoStack.current.pop()!;
    undoStack.current.push(config);
    setConfig(next);
  };

  const pageCount = useMemo(() => {
    if (!config) return 1;
    const maxFieldPage = config.fields.reduce((m, f) => Math.max(m, f.pageIndex || 0), 0);
    return Math.max(1, maxFieldPage + 1, config.behavior.pageTitles?.length || 1);
  }, [config]);

  const pageTitles = useMemo(
    () => normalizePageTitles(config?.behavior.pageTitles, pageCount),
    [config?.behavior.pageTitles, pageCount],
  );

  const selectedField = useMemo(
    () => config?.fields.find((f) => f.id === selectedFieldId) ?? null,
    [config?.fields, selectedFieldId],
  );

  // Add field to current active page
  const handleAddField = (type: FieldType) => {
    if (!config) return;
    const targetPage = config.behavior.layoutMode === 'multistep' ? activePageIndex : 0;
    const newField = buildNewField(type, targetPage);
    const nextFields = [...config.fields];

    if (config.behavior.layoutMode === 'multistep') {
      let lastIdxOnPage = -1;
      for (let i = 0; i < nextFields.length; i++) {
        if ((nextFields[i].pageIndex || 0) === targetPage) lastIdxOnPage = i;
      }
      if (lastIdxOnPage !== -1) nextFields.splice(lastIdxOnPage + 1, 0, newField);
      else {
        const firstLater = nextFields.findIndex((f) => (f.pageIndex || 0) > targetPage);
        if (firstLater !== -1) nextFields.splice(firstLater, 0, newField);
        else nextFields.push(newField);
      }
    } else {
      nextFields.push(newField);
    }

    updateConfig({ ...config, fields: nextFields });
    setActiveScreen('registration');
    setSelectedFieldId(newField.id);
    setInspectorSection('basic');
    setRightPanelMode('field');
  };

  const handleDropPayload = (
    payload: DragPayload,
    target:
      | { kind: 'field'; fieldId: string; position: 'before' | 'after' }
      | { kind: 'end'; pageIndex: number },
  ) => {
    if (!config) return;
    const isMultiStep = config.behavior.layoutMode === 'multistep';
    const nextFields = [...config.fields];

    if (target.kind === 'field') {
      const targetIndexRaw = nextFields.findIndex((f) => f.id === target.fieldId);
      if (targetIndexRaw === -1) return;
      const targetPage = isMultiStep ? nextFields[targetIndexRaw].pageIndex || 0 : 0;

      if (payload.kind === 'existing') {
        if (payload.fieldId === target.fieldId) return;
        const fromIdx = nextFields.findIndex((f) => f.id === payload.fieldId);
        if (fromIdx === -1) return;
        const [moved] = nextFields.splice(fromIdx, 1);
        const adjustedTarget = nextFields.findIndex((f) => f.id === target.fieldId);
        const insertIdx = target.position === 'before' ? adjustedTarget : adjustedTarget + 1;
        nextFields.splice(insertIdx, 0, { ...moved, pageIndex: targetPage });
        updateConfig({ ...config, fields: nextFields });
        setSelectedFieldId(moved.id);
        setRightPanelMode('field');
        return;
      }

      const created = buildNewField(payload.fieldType, targetPage);
      const insertIdx = target.position === 'before' ? targetIndexRaw : targetIndexRaw + 1;
      nextFields.splice(insertIdx, 0, created);
      updateConfig({ ...config, fields: nextFields });
      setSelectedFieldId(created.id);
      setInspectorSection('basic');
      setRightPanelMode('field');
      return;
    }

    // End of page drop
    const targetPage = isMultiStep ? target.pageIndex : 0;
    if (payload.kind === 'existing') {
      const fromIdx = nextFields.findIndex((f) => f.id === payload.fieldId);
      if (fromIdx === -1) return;
      const [moved] = nextFields.splice(fromIdx, 1);
      let insertIdx = nextFields.length;
      if (isMultiStep) {
        let lastIdx = -1;
        for (let i = 0; i < nextFields.length; i++) {
          if ((nextFields[i].pageIndex || 0) === targetPage) lastIdx = i;
        }
        if (lastIdx !== -1) insertIdx = lastIdx + 1;
        else {
          const firstLater = nextFields.findIndex((f) => (f.pageIndex || 0) > targetPage);
          if (firstLater !== -1) insertIdx = firstLater;
        }
      }
      nextFields.splice(insertIdx, 0, { ...moved, pageIndex: targetPage });
      updateConfig({ ...config, fields: nextFields });
      setSelectedFieldId(moved.id);
      setRightPanelMode('field');
      return;
    }

    const created = buildNewField(payload.fieldType, targetPage);
    let insertIdx = nextFields.length;
    if (isMultiStep) {
      let lastIdx = -1;
      for (let i = 0; i < nextFields.length; i++) {
        if ((nextFields[i].pageIndex || 0) === targetPage) lastIdx = i;
      }
      if (lastIdx !== -1) insertIdx = lastIdx + 1;
      else {
        const firstLater = nextFields.findIndex((f) => (f.pageIndex || 0) > targetPage);
        if (firstLater !== -1) insertIdx = firstLater;
      }
    }
    nextFields.splice(insertIdx, 0, created);
    updateConfig({ ...config, fields: nextFields });
    setSelectedFieldId(created.id);
    setInspectorSection('basic');
    setRightPanelMode('field');
  };

  const handleDuplicateField = (field: FormField) => {
    if (!config) return;
    const copyId = `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const copy: FormField = {
      ...structuredClone(field),
      id: copyId,
      label: `${field.label} (Copy)`,
    };
    const idx = config.fields.findIndex((f) => f.id === field.id);
    const nextFields = [...config.fields];
    nextFields.splice(idx + 1, 0, copy);
    updateConfig({ ...config, fields: nextFields });
    setSelectedFieldId(copyId);
    setRightPanelMode('field');
  };

  const handleDeleteField = (id: string) => {
    if (!config) return;
    const nextFields = config.fields.filter((f) => f.id !== id);
    const nextRules = config.logicRules.filter(
      (r) => r.sourceFieldId !== id && r.targetFieldId !== id,
    );
    updateConfig({ ...config, fields: nextFields, logicRules: nextRules });
    if (selectedFieldId === id) {
      setSelectedFieldId(null);
      setRightPanelMode('none');
    }
  };

  const handleAddPage = () => {
    if (!config) return;
    const currentTitles = normalizePageTitles(config.behavior.pageTitles, pageCount);
    const nextTitles = [...currentTitles, `Page ${pageCount + 1}`];
    updateConfig({
      ...config,
      behavior: { ...config.behavior, layoutMode: 'multistep', pageTitles: nextTitles },
    });
    setActiveScreen('registration');
    setActivePageIndex(nextTitles.length - 1);
  };

  const handleRenamePage = (pageIdx: number, title: string) => {
    if (!config) return;
    const nextTitles = normalizePageTitles(config.behavior.pageTitles, pageCount);
    nextTitles[pageIdx] = title;
    updateConfig({
      ...config,
      behavior: { ...config.behavior, pageTitles: nextTitles },
    });
  };

  const handleMovePage = (pageIdx: number, delta: -1 | 1) => {
    if (!config) return;
    const targetIdx = pageIdx + delta;
    if (targetIdx < 0 || targetIdx >= pageCount) return;

    const nextTitles = normalizePageTitles(config.behavior.pageTitles, pageCount);
    [nextTitles[pageIdx], nextTitles[targetIdx]] = [nextTitles[targetIdx], nextTitles[pageIdx]];

    const nextFields = config.fields.map((f) => {
      const p = f.pageIndex || 0;
      if (p === pageIdx) return { ...f, pageIndex: targetIdx };
      if (p === targetIdx) return { ...f, pageIndex: pageIdx };
      return f;
    });

    const nextRules = config.logicRules.map((r) => {
      if (r.action !== 'jump_to_page' || r.targetPageIndex === undefined) return r;
      if (r.targetPageIndex === pageIdx) return { ...r, targetPageIndex: targetIdx };
      if (r.targetPageIndex === targetIdx) return { ...r, targetPageIndex: pageIdx };
      return r;
    });

    updateConfig({
      ...config,
      fields: nextFields,
      logicRules: nextRules,
      behavior: { ...config.behavior, pageTitles: nextTitles },
    });
    setActivePageIndex(targetIdx);
  };

  const handleDeletePage = (pageIdx: number) => {
    if (!config || pageCount <= 1) return;
    const mergeTarget = Math.max(0, pageIdx - 1);
    const nextTitles = normalizePageTitles(config.behavior.pageTitles, pageCount).filter(
      (_, i) => i !== pageIdx,
    );
    const nextFields = config.fields.map((f) => {
      const p = f.pageIndex || 0;
      if (p === pageIdx) return { ...f, pageIndex: mergeTarget };
      if (p > pageIdx) return { ...f, pageIndex: p - 1 };
      return f;
    });
    const nextRules = config.logicRules.map((r) => {
      if (r.action !== 'jump_to_page' || r.targetPageIndex === undefined) return r;
      if (r.targetPageIndex === pageIdx) return { ...r, targetPageIndex: mergeTarget };
      if (r.targetPageIndex > pageIdx) return { ...r, targetPageIndex: r.targetPageIndex - 1 };
      return r;
    });

    updateConfig({
      ...config,
      fields: nextFields,
      logicRules: nextRules,
      behavior: {
        ...config.behavior,
        layoutMode: nextTitles.length <= 1 ? 'single' : 'multistep',
        pageTitles: nextTitles,
      },
    });
    setActivePageIndex(mergeTarget);
  };

  const handlePublish = async () => {
    if (!config) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    setPublishing(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/forms/${formId}/publish`, {
        method: 'POST',
        body: JSON.stringify({ draftConfig: config }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice('error', data.error || 'Could not publish form.');
        return;
      }
      setForm(data.form);
      lastSavedRef.current = JSON.stringify(config);
      setSaveState('saved');
      showNotice(
        'success',
        `Published version ${data.form.publishedVersionNumber}. Public link and QR code remain unchanged.`,
      );
    } catch {
      showNotice('error', 'Failed to publish form. Please retry.');
    } finally {
      setPublishing(false);
    }
  };

  const loadVersions = async () => {
    setShowVersions(true);
    try {
      const res = await authFetch(`/api/forms/${formId}/versions`);
      const data = await res.json();
      if (res.ok) setVersions(data.versions || []);
    } catch {
      // Ignore quietly
    }
  };

  const restoreVersion = async (versionId: number) => {
    try {
      const res = await authFetch(`/api/forms/${formId}/versions/${versionId}/restore`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice('error', data.error || 'Unable to restore version.');
        return;
      }
      setForm(data.form);
      setConfig(data.form.draftConfig);
      lastSavedRef.current = JSON.stringify(data.form.draftConfig);
      setShowVersions(false);
      showNotice('success', 'Restored selected version into your draft. Publish when ready.');
    } catch {
      showNotice('error', 'Unable to restore version.');
    }
  };

  const handleSaveBrandKit = async (name: string) => {
    if (!config) return;
    try {
      const d = config.design;
      const res = await authFetch(`/api/workspaces/${workspaceId}/brand-kits`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          logoUrl: d.logoUrl,
          primaryColor: d.accentColor,
          secondaryColor: d.secondaryColor,
          backgroundColor: d.backgroundColor,
          fontFamily: d.fontFamily,
          backgroundJson: {
            backgroundType: d.backgroundType,
            backgroundGradientFrom: d.backgroundGradientFrom,
            backgroundGradientTo: d.backgroundGradientTo,
            backgroundGradientAngle: d.backgroundGradientAngle,
            backgroundImageUrl: d.backgroundImageUrl,
          },
        }),
      });
      if (!res.ok) throw new Error('Failed to save kit');
      onBrandKitSaved();
      showNotice('success', `Saved "${name}" to workspace brand kits.`);
    } catch {
      showNotice('error', 'Could not save brand kit.');
    }
  };

  const saveFormLimitsAndStatus = async (statusOverride?: FormStatus) => {
    if (!config) return;
    await persistDraft(config, {
      status: statusOverride,
      responseLimit: responseLimitInput.trim() ? Number(responseLimitInput) : null,
      deadlineAt: deadlineInput ? new Date(deadlineInput).toISOString() : null,
    });
    showNotice('success', 'Publishing rules updated.');
  };

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#F4F5F7] dark:bg-[#090E1A] text-slate-500 text-sm">
        Opening Creator Studio...
      </div>
    );
  }

  if (loadError || !form || !config) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4 bg-[#F4F5F7] dark:bg-[#090E1A] p-6 text-center">
        <p className="text-red-500 text-sm">{loadError || 'Form not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  const isEditingActions = rightPanelMode === 'actions';

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#F4F5F7] dark:bg-[#090E1A] text-slate-900 dark:text-slate-100">
      {/* Fillout-Inspired Clean Top Bar */}
      <header className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] flex items-center justify-between gap-4 shrink-0">
        {/* Left: Home & Form Title */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            title="Back to Dashboard"
            aria-label="Back to Dashboard"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <Home className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold truncate leading-tight">
              {config.title || 'Untitled Form'}
            </h1>
            <p className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap leading-tight">
              {saveState === 'saving'
                ? 'Saving...'
                : saveState === 'dirty'
                  ? 'Unsaved changes'
                  : saveState === 'error'
                    ? 'Save failed'
                    : 'Saved'}
              {form.publishedVersionNumber > 0
                ? ` · v${form.publishedVersionNumber}${form.hasUnpublishedChanges ? ' (draft ahead)' : ''}`
                : ' · Draft'}
            </p>
          </div>
        </div>

        {/* Center: Clean Segmented Tabs */}
        <div className="hidden md:flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setRightPanelMode((m) => (m === 'actions' ? 'none' : m))}
            className={`px-3.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              !isEditingActions
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => setRightPanelMode('actions')}
            className={`px-3.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              isEditingActions
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Actions
          </button>
          <button
            type="button"
            onClick={() => onOpenShare(form)}
            className="px-3.5 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 transition-colors whitespace-nowrap"
          >
            Share
          </button>
          <button
            type="button"
            onClick={() => onOpenResponses(form)}
            className="px-3.5 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 transition-colors whitespace-nowrap tabular-nums"
          >
            Results{form.responseCount > 0 ? ` (${form.responseCount})` : ''}
          </button>
        </div>

        {/* Right: History, Settings, Preview, Publish */}
        <div className="flex items-center justify-end gap-1.5 flex-1 shrink-0">
          <button
            type="button"
            aria-label="Undo"
            title="Undo"
            onClick={handleUndo}
            disabled={undoStack.current.length === 0}
            className="hidden sm:inline-flex p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            title="Redo"
            onClick={handleRedo}
            disabled={redoStack.current.length === 0}
            className="hidden sm:inline-flex p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Version history"
            aria-label="Version history"
            onClick={loadVersions}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Clock className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Form settings"
            aria-label="Form settings"
            onClick={() => setRightPanelMode((m) => (m === 'settings' ? 'none' : 'settings'))}
            className={`p-2 rounded-lg transition-colors ${
              rightPanelMode === 'settings'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setFullPreviewScreen('interactive');
              setFullPreviewKey((k) => k + 1);
              setShowFullPreview(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={handlePublish}
            className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {publishing
              ? 'Publishing...'
              : form.publishedVersionNumber > 0
                ? 'Publish'
                : 'Publish'}
          </button>
        </div>
      </header>

      {/* Feedback Banner */}
      {banner && (
        <div
          role="status"
          className={`px-4 py-2 text-xs flex items-center justify-between gap-4 border-b shrink-0 ${
            banner.type === 'error'
              ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 3-Column Studio */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left: Categorized Draggable Field Palette */}
        {!isEditingActions && (
          <FieldPalette
            onAddField={handleAddField}
            onStartDragNewField={(fieldType) => setExternalDrag({ kind: 'new', fieldType })}
            onEndDrag={() => setExternalDrag(null)}
          />
        )}

        {/* Center: True Interactive WYSIWYG Canvas */}
        <InteractiveFormCanvas
          config={config}
          activeScreen={activeScreen}
          activePageIndex={Math.min(activePageIndex, pageCount - 1)}
          pageCount={pageCount}
          pageTitles={pageTitles}
          selectedFieldId={selectedFieldId}
          previewDevice={previewDevice}
          rightPanelMode={rightPanelMode}
          externalDrag={externalDrag}
          onChange={updateConfig}
          onSelectScreen={setActiveScreen}
          onSelectPage={setActivePageIndex}
          onSelectField={(fieldId, section = 'basic') => {
            setSelectedFieldId(fieldId);
            setInspectorSection(section);
            if (fieldId) setRightPanelMode('field');
            else if (rightPanelMode === 'field') setRightPanelMode('none');
          }}
          onChangeDevice={setPreviewDevice}
          onOpenTheme={() => setRightPanelMode((m) => (m === 'theme' ? 'none' : 'theme'))}
          onOpenLogic={() => setRightPanelMode((m) => (m === 'logic' ? 'none' : 'logic'))}
          onAddPage={handleAddPage}
          onRenamePage={handleRenamePage}
          onMovePage={handleMovePage}
          onDeletePage={handleDeletePage}
          onDuplicateField={handleDuplicateField}
          onDeleteField={handleDeleteField}
          onDropPayload={handleDropPayload}
          onClearDrag={() => setExternalDrag(null)}
        />

        {/* Right: Clean Contextual Inspector */}
        {rightPanelMode !== 'none' && (
          <aside className="w-[320px] xl:w-[340px] shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] flex flex-col min-h-0">
            {rightPanelMode === 'field' && selectedField && (
              <FieldInspector
                workspaceId={workspaceId}
                config={config}
                field={selectedField}
                pageCount={pageCount}
                pageTitles={pageTitles}
                focusSection={inspectorSection}
                onChange={updateConfig}
                onDuplicate={handleDuplicateField}
                onDelete={handleDeleteField}
                onJumpPage={(idx) => {
                  setActiveScreen('registration');
                  setActivePageIndex(idx);
                }}
                onClose={() => {
                  setSelectedFieldId(null);
                  setRightPanelMode('none');
                }}
              />
            )}

            {rightPanelMode === 'theme' && (
              <div className="flex flex-col h-full min-h-0">
                <div className="h-12 px-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRightPanelMode('none')}
                      aria-label="Close theme panel"
                      className="p-1 -ml-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Theme
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900">
                    {(['easy', 'advanced'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setStudioMode(m)}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          studioMode === m
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500'
                        }`}
                      >
                        {m === 'easy' ? 'Easy' : 'Advanced'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto studio-scroll p-4">
                  <DesignStudioPanel
                    workspaceId={workspaceId}
                    config={config}
                    studioMode={studioMode}
                    brandKits={brandKits}
                    onChange={updateConfig}
                    onSaveBrandKit={handleSaveBrandKit}
                  />
                </div>
              </div>
            )}

            {rightPanelMode === 'logic' && (
              <LogicInspector
                config={config}
                pageCount={pageCount}
                pageTitles={pageTitles}
                onChange={updateConfig}
                onClose={() => setRightPanelMode('none')}
              />
            )}

            {rightPanelMode === 'actions' && (
              <div className="flex flex-col h-full min-h-0">
                <div className="h-12 px-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRightPanelMode('none')}
                    aria-label="Close actions panel"
                    className="p-1 -ml-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Buttons & Actions
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto studio-scroll p-4">
                  <SmartActionsPanel
                    config={config}
                    studioMode={studioMode}
                    onChange={updateConfig}
                    onJumpPreviewScreen={(screen) => setActiveScreen(screen)}
                  />
                </div>
              </div>
            )}

            {rightPanelMode === 'settings' && (
              <div className="flex flex-col h-full min-h-0">
                <div className="h-12 px-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRightPanelMode('none')}
                    aria-label="Close settings panel"
                    className="p-1 -ml-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Form Settings
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto studio-scroll p-4 flex flex-col gap-5 text-sm">
                  {/* Welcome Screen Settings */}
                  <section className="flex flex-col gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold">Welcome screen</h3>
                      <ToggleSwitch
                        label="Enable welcome screen"
                        checked={config.welcome.enabled}
                        onChange={(checked) => {
                          updateConfig({
                            ...config,
                            welcome: { ...config.welcome, enabled: checked },
                          });
                          if (checked) setActiveScreen('welcome');
                          else if (activeScreen === 'welcome') setActiveScreen('registration');
                        }}
                      />
                    </div>
                    {config.welcome.enabled && (
                      <>
                        <label className="flex flex-col gap-1">
                          <span className="text-xs text-slate-500">Start button text</span>
                          <input
                            type="text"
                            value={config.welcome.buttonText}
                            onChange={(e) =>
                              updateConfig({
                                ...config,
                                welcome: { ...config.welcome, buttonText: e.target.value },
                              })
                            }
                            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                        </label>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-600 dark:text-slate-300">
                            Show cover image
                          </span>
                          <ToggleSwitch
                            label="Show cover image"
                            checked={config.welcome.showCoverImage}
                            onChange={(checked) =>
                              updateConfig({
                                ...config,
                                welcome: { ...config.welcome, showCoverImage: checked },
                              })
                            }
                          />
                        </div>
                        {config.welcome.showCoverImage && (
                          <ImageUploadField
                            workspaceId={workspaceId}
                            label="Cover image"
                            value={config.welcome.coverImageUrl}
                            maxDimension={1600}
                            onChange={(url) =>
                              updateConfig({
                                ...config,
                                welcome: { ...config.welcome, coverImageUrl: url },
                              })
                            }
                          />
                        )}
                      </>
                    )}
                  </section>

                  {/* Ending / Confirmation Settings */}
                  <section className="flex flex-col gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-xs font-semibold">Ending screen</h3>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-slate-500">Optional redirect URL</span>
                      <input
                        type="url"
                        placeholder="https://..."
                        value={config.confirmation.redirectUrl}
                        onChange={(e) =>
                          updateConfig({
                            ...config,
                            confirmation: { ...config.confirmation, redirectUrl: e.target.value },
                          })
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                    </label>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        Show reference ID
                      </span>
                      <ToggleSwitch
                        label="Show reference ID"
                        checked={config.confirmation.showSubmissionId}
                        onChange={(checked) =>
                          updateConfig({
                            ...config,
                            confirmation: { ...config.confirmation, showSubmissionId: checked },
                          })
                        }
                      />
                    </div>
                  </section>

                  {/* Publishing & Limits */}
                  <section className="flex flex-col gap-3">
                    <h3 className="text-xs font-semibold">Publishing & limits</h3>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-slate-500">Form status</span>
                      <select
                        value={form.status}
                        onChange={(e) => void saveFormLimitsAndStatus(e.target.value as FormStatus)}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        <option value="draft">Draft</option>
                        <option value="published" disabled={!form.publishedVersionId}>
                          Published (Live)
                        </option>
                        <option value="paused">Paused</option>
                        <option value="closed">Closed</option>
                        <option value="archived">Archived</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-slate-500">Response limit</span>
                      <input
                        type="number"
                        min={1}
                        placeholder="Unlimited"
                        value={responseLimitInput}
                        onChange={(e) => setResponseLimitInput(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-slate-500">Deadline</span>
                      <input
                        type="datetime-local"
                        value={deadlineInput}
                        onChange={(e) => setDeadlineInput(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void saveFormLimitsAndStatus()}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
                    >
                      Apply limit & deadline
                    </button>
                    <label className="flex flex-col gap-1 pt-2">
                      <span className="text-xs text-slate-500">Privacy notice</span>
                      <textarea
                        rows={2}
                        value={config.behavior.privacyNoticeText}
                        onChange={(e) =>
                          updateConfig({
                            ...config,
                            behavior: { ...config.behavior, privacyNoticeText: e.target.value },
                          })
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs resize-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-slate-500">Closed message</span>
                      <textarea
                        rows={2}
                        value={config.behavior.closedMessage}
                        onChange={(e) =>
                          updateConfig({
                            ...config,
                            behavior: { ...config.behavior, closedMessage: e.target.value },
                          })
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs resize-none"
                      />
                    </label>
                  </section>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Version History Drawer */}
      {showVersions && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="w-full max-w-md bg-white dark:bg-[#0D1424] border-l border-slate-200 dark:border-slate-800 h-full flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Published Version History</h2>
              <button
                type="button"
                onClick={() => setShowVersions(false)}
                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
              {versions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No published snapshots yet. Click Publish to create version 1.
                </p>
              ) : (
                versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-semibold tabular-nums">
                        Version {ver.versionNumber}
                        {form.publishedVersionId === ver.id ? ' · Current Live' : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {new Date(ver.publishedAt).toLocaleString()}
                      </p>
                      {ver.note && <p className="text-[11px] text-slate-400 mt-1">{ver.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => void restoreVersion(ver.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restore draft
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Draft Preview Overlay */}
      {showFullPreview && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#060A13] text-slate-100">
          <div className="h-12 px-4 border-b border-slate-800 bg-[#0D1424] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-semibold text-white whitespace-nowrap">
                Draft Preview
              </span>
              <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                Test your form end-to-end before publishing
              </span>
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900 border border-slate-800">
              {(
                [
                  { id: 'interactive', label: 'Flow' },
                  { id: 'welcome', label: 'Welcome' },
                  { id: 'registration', label: 'Form' },
                  { id: 'confirmation', label: 'Done' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setFullPreviewScreen(item.id);
                    if (item.id === 'interactive') setFullPreviewKey((k) => k + 1);
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                    fullPreviewScreen === item.id
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowFullPreview(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-200 text-xs font-semibold whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              Exit preview
            </button>
          </div>

          <div
            className={`flex-1 min-h-0 overflow-hidden flex flex-col ${
              previewDevice === 'desktop' ? '' : 'items-center p-4 sm:p-6'
            }`}
          >
            <div
              className={`w-full h-full min-h-0 flex flex-col overflow-y-auto overflow-x-hidden studio-scroll ${
                previewDevice === 'mobile'
                  ? 'max-w-[390px] rounded-[28px] border border-slate-700 shadow-2xl'
                  : previewDevice === 'tablet'
                    ? 'max-w-[768px] rounded-2xl border border-slate-700 shadow-2xl'
                    : ''
              }`}
            >
              <FormRenderer
                key={fullPreviewKey}
                config={config}
                mode="preview"
                forcedScreen={fullPreviewScreen === 'interactive' ? undefined : fullPreviewScreen}
                previewDevice={previewDevice}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
