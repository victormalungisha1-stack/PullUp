import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Copy,
  FileText,
  FolderPlus,
  LayoutTemplate,
  LogOut,
  Moon,
  Palette,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  BrandKitRecord,
  FormRecord,
  WorkspaceRole,
  WorkspaceSummary,
} from '../types/pullup.ts';
import { STARTER_TEMPLATES } from '../lib/templates.ts';
import { authFetch } from '../lib/firebase.ts';

interface DashboardProps {
  userEmail: string;
  userName: string;
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary;
  brandKits: BrandKitRecord[];
  darkTheme: boolean;
  onToggleTheme: () => void;
  onSelectWorkspace: (ws: WorkspaceSummary) => void;
  onWorkspacesChanged: (list: WorkspaceSummary[], selectId?: number) => void;
  onOpenStudio: (formId: number) => void;
  onOpenResponses: (form: FormRecord) => void;
  onOpenShare: (form: FormRecord) => void;
  onRefreshBrandKits: () => void;
  onSignOut: () => void;
}

type DashSection = 'forms' | 'templates' | 'brandkits' | 'team';

export function Dashboard({
  userEmail,
  userName,
  workspaces,
  activeWorkspace,
  brandKits,
  darkTheme,
  onToggleTheme,
  onSelectWorkspace,
  onWorkspacesChanged,
  onOpenStudio,
  onOpenResponses,
  onOpenShare,
  onRefreshBrandKits,
  onSignOut,
}: DashboardProps) {
  const [section, setSection] = useState<DashSection>('forms');
  const [forms, setForms] = useState<FormRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('updated');
  const [error, setError] = useState<string | null>(null);

  // Create modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [creating, setCreating] = useState(false);

  // New workspace modal
  const [showNewWs, setShowNewWs] = useState(false);
  const [newWsName, setNewWsName] = useState('');

  // Team state
  const [members, setMembers] = useState<
    Array<{ id: number; email: string; role: WorkspaceRole; displayName: string | null }>
  >([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'response_manager' | 'viewer'>('editor');

  const fetchForms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (sortBy) qs.set('sort', sortBy);
      const res = await authFetch(`/api/workspaces/${activeWorkspace.id}/forms?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load forms.');
      setForms(data.forms || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace forms.');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace.id, search, statusFilter, sortBy]);

  useEffect(() => {
    void fetchForms();
  }, [fetchForms]);

  const fetchMembers = useCallback(async () => {
    try {
      const res = await authFetch(`/api/workspaces/${activeWorkspace.id}/members`);
      const data = await res.json();
      if (res.ok) setMembers(data.members || []);
    } catch {
      // Non-fatal
    }
  }, [activeWorkspace.id]);

  useEffect(() => {
    if (section === 'team') void fetchMembers();
  }, [section, fetchMembers]);

  const createBlankForm = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await authFetch(`/api/workspaces/${activeWorkspace.id}/forms`, {
        method: 'POST',
        body: JSON.stringify({ title: createTitle.trim() || 'Untitled Registration Form' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create form.');
      setShowCreateModal(false);
      setCreateTitle('');
      onOpenStudio(data.form.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create form.');
    } finally {
      setCreating(false);
    }
  };

  const createFromTemplate = async (templateId: string) => {
    setCreating(true);
    setError(null);
    try {
      const res = await authFetch(`/api/workspaces/${activeWorkspace.id}/forms`, {
        method: 'POST',
        body: JSON.stringify({ templateId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create from template.');
      onOpenStudio(data.form.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create form.');
    } finally {
      setCreating(false);
    }
  };

  const generateWithAi = async () => {
    if (aiPrompt.trim().length < 8) {
      setError('Describe your form in a short sentence (at least 8 characters).');
      return;
    }
    setAiBusy(true);
    setError(null);
    try {
      const genRes = await authFetch('/api/ai/generate-form', {
        method: 'POST',
        body: JSON.stringify({ prompt: aiPrompt.trim() }),
      });
      const genData = await genRes.json();
      if (!genRes.ok) throw new Error(genData.error || 'AI generation failed.');

      const createRes = await authFetch(`/api/workspaces/${activeWorkspace.id}/forms`, {
        method: 'POST',
        body: JSON.stringify({
          title: genData.config.title,
          category: genData.category || 'AI Draft',
          config: genData.config,
        }),
      });
      const createData = await createRes.json();
      if (!createRes.ok) throw new Error(createData.error || 'Failed to save generated draft.');

      setShowCreateModal(false);
      setAiPrompt('');
      onOpenStudio(createData.form.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI form draft could not be generated.');
    } finally {
      setAiBusy(false);
    }
  };

  const duplicateForm = async (formId: number) => {
    try {
      const res = await authFetch(`/api/forms/${formId}/duplicate`, { method: 'POST' });
      if (!res.ok) throw new Error('Duplicate failed.');
      await fetchForms();
    } catch {
      setError('Could not duplicate form.');
    }
  };

  const deleteForm = async (formId: number) => {
    try {
      const res = await authFetch(`/api/forms/${formId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      setForms((prev) => prev.filter((f) => f.id !== formId));
    } catch {
      setError('Could not delete form.');
    }
  };

  const createWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    try {
      const res = await authFetch('/api/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: newWsName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create workspace.');
      setNewWsName('');
      setShowNewWs(false);
      onWorkspacesChanged(data.workspaces, data.workspace.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create workspace.');
    }
  };

  const inviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch(`/api/workspaces/${activeWorkspace.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to invite member.');
      setInviteEmail('');
      await fetchMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not invite member.');
    }
  };

  const removeMember = async (memberId: number) => {
    try {
      await authFetch(`/api/workspaces/${activeWorkspace.id}/members/${memberId}`, {
        method: 'DELETE',
      });
      await fetchMembers();
    } catch {
      setError('Could not remove member.');
    }
  };

  const deleteBrandKit = async (kitId: number) => {
    try {
      await authFetch(`/api/workspaces/${activeWorkspace.id}/brand-kits/${kitId}`, {
        method: 'DELETE',
      });
      onRefreshBrandKits();
    } catch {
      setError('Could not delete brand kit.');
    }
  };

  const canEdit = activeWorkspace.role === 'owner' || activeWorkspace.role === 'editor';
  const totalResponses = forms.reduce((sum, f) => sum + f.responseCount, 0);
  const publishedCount = forms.filter((f) => f.status === 'published').length;

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#090E1A] text-slate-900 dark:text-slate-100">
      {/* Sidebar */}
      <aside className="w-60 xl:w-64 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] flex flex-col shrink-0">
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <span
            className="text-lg font-bold tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Pull Up
          </span>
          <button
            type="button"
            aria-label="Toggle editor theme"
            onClick={onToggleTheme}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {darkTheme ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Workspace Switcher */}
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-2">
          <select
            value={activeWorkspace.id}
            onChange={(e) => {
              const target = workspaces.find((w) => w.id === Number(e.target.value));
              if (target) onSelectWorkspace(target);
            }}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-medium"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowNewWs(true)}
            className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-blue-600 dark:hover:text-blue-400"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            New workspace
          </button>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 p-3 flex flex-col gap-1">
          {(
            [
              { id: 'forms', label: 'Forms', icon: FileText },
              { id: 'templates', label: 'Templates', icon: LayoutTemplate },
              { id: 'brandkits', label: 'Brand Kits', icon: Palette },
              { id: 'team', label: 'Team & Access', icon: Users },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Account Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium truncate">{userName || userEmail}</p>
            <p className="text-[11px] text-slate-500 truncate capitalize">
              {activeWorkspace.role.replace('_', ' ')}
            </p>
          </div>
          <button
            type="button"
            title="Sign out"
            onClick={onSignOut}
            className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] flex items-center justify-between gap-4 shrink-0">
          <h1 className="text-sm font-semibold">
            {section === 'forms'
              ? `${activeWorkspace.name} / Forms`
              : section === 'templates'
                ? 'Starter Templates'
                : section === 'brandkits'
                  ? 'Workspace Brand Kits'
                  : 'Team & Access'}
          </h1>
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New form
            </button>
          )}
        </header>

        <div className="flex-1 overflow-y-auto p-8 max-w-6xl w-full mx-auto flex flex-col gap-6">
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* ================= FORMS SECTION ================= */}
          {section === 'forms' && (
            <>
              {/* Clean summary numbers */}
              <div className="grid grid-cols-3 gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Forms</p>
                  <p className="text-2xl font-semibold tabular-nums mt-1">{forms.length}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Published</p>
                  <p className="text-2xl font-semibold tabular-nums mt-1">{publishedCount}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total responses</p>
                  <p className="text-2xl font-semibold tabular-nums mt-1">{totalResponses}</p>
                </div>
              </div>

              {/* Filters & Search */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900">
                  {(['all', 'published', 'draft', 'paused', 'closed'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusFilter(s)}
                      className={`px-3 py-1 rounded-md text-xs font-medium capitalize ${
                        statusFilter === s
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search forms..."
                      className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs w-52"
                    />
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="updated">Recently updated</option>
                    <option value="responses">Most responses</option>
                    <option value="title">Title A–Z</option>
                  </select>
                </div>
              </div>

              {/* Forms Table */}
              {loading ? (
                <div className="py-12 text-sm text-slate-500">Loading forms...</div>
              ) : forms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center">
                  <p className="text-sm font-semibold">No forms yet</p>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    Create a blank form, pick a starter template, or describe your form to generate a draft.
                  </p>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(true)}
                      className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                    >
                      Create your first form
                    </button>
                  )}
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0D1424]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="px-5 py-3 font-medium">Form</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium text-right">Responses</th>
                        <th className="px-4 py-3 font-medium">Updated</th>
                        <th className="px-5 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                      {forms.map((form) => (
                        <tr
                          key={form.id}
                          onClick={() => onOpenStudio(form.id)}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                        >
                          <td className="px-5 py-3.5">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {form.title}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {form.category}
                              {form.publishedVersionNumber > 0
                                ? ` · v${form.publishedVersionNumber}`
                                : ''}
                              {form.hasUnpublishedChanges ? ' · unpublished edits' : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 capitalize text-slate-600 dark:text-slate-300">
                            {form.status}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums font-medium">
                            {form.responseCount}
                          </td>
                          <td className="px-4 py-3.5 text-slate-500 tabular-nums whitespace-nowrap">
                            {new Date(form.updatedAt).toLocaleDateString()}
                          </td>
                          <td
                            className="px-5 py-3.5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title="Responses"
                                onClick={() => onOpenResponses(form)}
                                className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                              >
                                <BarChart3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Share & QR code"
                                onClick={() => onOpenShare(form)}
                                className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                              </button>
                              {canEdit && (
                                <>
                                  <button
                                    type="button"
                                    title="Duplicate"
                                    onClick={() => void duplicateForm(form.id)}
                                    className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Delete"
                                    onClick={() => void deleteForm(form.id)}
                                    className="p-1.5 rounded hover:bg-red-500/15 text-slate-500 hover:text-red-500"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ================= TEMPLATES SECTION ================= */}
          {section === 'templates' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {STARTER_TEMPLATES.map((tpl) => (
                <article
                  key={tpl.id}
                  className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] flex flex-col"
                >
                  {tpl.heroImage ? (
                    <img
                      src={tpl.heroImage}
                      alt={tpl.name}
                      referrerPolicy="no-referrer"
                      className="h-36 w-full object-cover"
                    />
                  ) : (
                    <div
                      className="h-36 w-full flex items-end p-4"
                      style={{ backgroundColor: tpl.accentPreview }}
                    >
                      <span className="text-xs font-medium text-white/80">{tpl.category}</span>
                    </div>
                  )}
                  <div className="p-5 flex-1 flex flex-col gap-2">
                    <p className="text-xs text-slate-500">{tpl.category}</p>
                    <h3 className="text-base font-semibold">{tpl.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed flex-1">
                      {tpl.summary}
                    </p>
                    {canEdit && (
                      <button
                        type="button"
                        disabled={creating}
                        onClick={() => void createFromTemplate(tpl.id)}
                        className="mt-3 w-full py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
                      >
                        Use template
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* ================= BRAND KITS SECTION ================= */}
          {section === 'brandkits' && (
            <div className="flex flex-col gap-4">
              <p className="text-xs text-slate-500">
                Save reusable colours, typography, and backgrounds directly from the Design panel in Creator Studio.
              </p>
              {brandKits.length === 0 ? (
                <div className="p-10 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                  No brand kits saved yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {brandKits.map((kit) => (
                    <div
                      key={kit.id}
                      className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold">{kit.name}</h3>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => void deleteBrandKit(kit.id)}
                            className="text-slate-400 hover:text-red-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">{kit.fontFamily}</p>
                      <div className="flex items-center gap-2">
                        {[kit.primaryColor, kit.secondaryColor, kit.backgroundColor].map((c, i) => (
                          <div key={i} className="flex items-center gap-1 text-[11px] font-mono text-slate-500">
                            <span className="w-4 h-4 rounded-full border border-slate-300/40" style={{ backgroundColor: c }} />
                            <span>{c}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= TEAM SECTION ================= */}
          {section === 'team' && (
            <div className="flex flex-col gap-6 max-w-2xl">
              {activeWorkspace.role === 'owner' && (
                <form
                  onSubmit={inviteMember}
                  className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
                >
                  <label className="flex-1 flex flex-col gap-1">
                    <span className="text-xs text-slate-500">Collaborator email</span>
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="colleague@organisation.org"
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-slate-500">Role</span>
                    <select
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(e.target.value as 'editor' | 'response_manager' | 'viewer')
                      }
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="editor">Editor</option>
                      <option value="response_manager">Response manager</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
                  >
                    Add member
                  </button>
                </form>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0D1424]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="px-5 py-3 font-medium">Member</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-5 py-3 text-right font-medium">Access</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium">{m.displayName || m.email}</p>
                          <p className="text-[11px] text-slate-500">{m.email}</p>
                        </td>
                        <td className="px-4 py-3 capitalize text-slate-600 dark:text-slate-300">
                          {m.role.replace('_', ' ')}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {activeWorkspace.role === 'owner' && m.role !== 'owner' ? (
                            <button
                              type="button"
                              onClick={() => void removeMember(m.id)}
                              className="text-xs text-red-500 hover:underline"
                            >
                              Remove
                            </button>
                          ) : (
                            <span className="text-slate-400">Active</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* New Form Modal (Blank / AI Draft) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Create a new form</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col gap-6">
              {/* Start Blank */}
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold">Start from scratch</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Form title (e.g., Youth Camp Registration)"
                    value={createTitle}
                    onChange={(e) => setCreateTitle(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="button"
                    disabled={creating}
                    onClick={() => void createBlankForm()}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shrink-0"
                  >
                    Create
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-col gap-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                  <span>Generate a draft with AI</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Describe the event, questions, and style you want. Review and edit everything before publishing.
                </p>
                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Example: Registration form for a Saturday campus photography workshop with name, email, phone, camera level, preferred session, and consent."
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs resize-none"
                />
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void generateWithAi()}
                  className="self-end px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {aiBusy ? 'Generating draft...' : 'Generate draft'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Workspace Modal */}
      {showNewWs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <form
            onSubmit={createWorkspace}
            className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] p-5 flex flex-col gap-4"
          >
            <h2 className="text-sm font-semibold">Create workspace</h2>
            <input
              type="text"
              required
              autoFocus
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="e.g., Campus Events Team"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewWs(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
