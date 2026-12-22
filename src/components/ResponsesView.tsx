import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, Search, Trash2, X } from 'lucide-react';
import type { FormAnalytics, FormRecord, FormResponseRecord } from '../types/pullup.ts';
import { authFetch } from '../lib/firebase.ts';

interface ResponsesViewProps {
  form: FormRecord;
  onBack: () => void;
  onOpenStudio: (formId: number) => void;
}

export function ResponsesView({ form, onBack, onOpenStudio }: ResponsesViewProps) {
  const [view, setView] = useState<'table' | 'analytics'>('table');
  const [search, setSearch] = useState('');
  const [responses, setResponses] = useState<FormResponseRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [analytics, setAnalytics] = useState<FormAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<FormResponseRecord | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fields = form.draftConfig.fields.filter((f) => f.type !== 'section');

  const fetchResponses = async () => {
    setLoading(true);
    setError(null);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const [respRes, anRes] = await Promise.all([
        authFetch(`/api/forms/${form.id}/responses${q}`),
        authFetch(`/api/forms/${form.id}/analytics`),
      ]);
      const respData = await respRes.json();
      const anData = await anRes.json();
      if (!respRes.ok) throw new Error(respData.error || 'Failed to load responses.');
      setResponses(respData.responses || []);
      setTotal(respData.total ?? 0);
      if (anRes.ok) setAnalytics(anData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load responses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchResponses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.id]);

  const handleExport = async (format: 'csv' | 'xlsx') => {
    setExporting(format);
    try {
      const qs = new URLSearchParams({ format });
      if (search.trim()) qs.set('search', search.trim());
      const res = await authFetch(`/api/forms/${form.id}/export?${qs.toString()}`);
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${form.slug}-responses.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError('Could not export responses. Ensure you have response manager permissions.');
    } finally {
      setExporting(null);
    }
  };

  const handleDelete = async (respId: number) => {
    try {
      const res = await authFetch(`/api/forms/${form.id}/responses/${respId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Could not delete response.');
      }
      setResponses((prev) => prev.filter((r) => r.id !== respId));
      setTotal((t) => Math.max(0, t - 1));
      if (selected?.id === respId) setSelected(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const formatCell = (val: unknown) => {
    if (val === undefined || val === null || val === '') return '—';
    if (Array.isArray(val)) return val.join(', ');
    if (typeof val === 'boolean') return val ? 'Yes' : 'No';
    return String(val);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090E1A] text-slate-900 dark:text-slate-100">
      <header className="h-14 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Dashboard
          </button>
          <span className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
          <h1 className="text-sm font-semibold truncate">{form.title}</h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenStudio(form.id)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Open Studio
          </button>
          <button
            type="button"
            disabled={!!exporting}
            onClick={() => void handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            disabled={!!exporting}
            onClick={() => void handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col gap-6">
        {/* Top Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total responses</p>
            <p className="text-3xl font-semibold tabular-nums mt-1">
              {analytics?.totalResponses ?? total}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Last 7 days</p>
            <p className="text-3xl font-semibold tabular-nums mt-1">
              {analytics?.responsesLast7Days ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Smart Action clicks</p>
            <p className="text-3xl font-semibold tabular-nums mt-1">
              {analytics?.smartActionStats.reduce((sum, s) => sum + s.clicks, 0) ?? 0}
            </p>
          </div>
        </div>

        {/* View Toggle & Search */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setView('table')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                view === 'table'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Responses Table
            </button>
            <button
              type="button"
              onClick={() => setView('analytics')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                view === 'analytics'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Summary & Smart Actions
            </button>
          </div>

          {view === 'table' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchResponses();
              }}
              className="flex items-center gap-2"
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search responses..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs w-64"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Filter
              </button>
            </form>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500 py-10">Loading responses...</p>
        ) : view === 'table' ? (
          responses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No responses yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Publish and share your public link or QR code to start collecting submissions.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1424]">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="px-4 py-3 font-medium whitespace-nowrap">ID</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Submitted</th>
                    {fields.slice(0, 5).map((f) => (
                      <th key={f.id} className="px-4 py-3 font-medium whitespace-nowrap max-w-[200px] truncate">
                        {f.label}
                      </th>
                    ))}
                    <th className="px-4 py-3 font-medium text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                  {responses.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelected(r)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                        #{r.id}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300 tabular-nums">
                        {new Date(r.submittedAt).toLocaleString()}
                      </td>
                      {fields.slice(0, 5).map((f) => (
                        <td
                          key={f.id}
                          className="px-4 py-3 max-w-[220px] truncate text-slate-800 dark:text-slate-200"
                        >
                          {formatCell(r.answers[f.id])}
                        </td>
                      ))}
                      <td
                        className="px-4 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          aria-label="Delete response"
                          onClick={() => void handleDelete(r.id)}
                          className="p-1 text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="flex flex-col gap-8">
            {/* 14-day Trend Bars */}
            {analytics && (
              <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424]">
                <h2 className="text-sm font-semibold mb-4">Submissions (Last 14 Days)</h2>
                <div className="flex items-end gap-1.5 h-36">
                  {analytics.dailyTrend.map((pt) => {
                    const maxVal = Math.max(1, ...analytics.dailyTrend.map((d) => d.count));
                    const heightPct = Math.round((pt.count / maxVal) * 100);
                    return (
                      <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                        <span className="text-[10px] font-mono tabular-nums text-slate-500">
                          {pt.count > 0 ? pt.count : ''}
                        </span>
                        <div
                          className="w-full rounded-t bg-blue-600/85 min-h-[3px]"
                          style={{ height: `${Math.max(pt.count > 0 ? 10 : 3, heightPct)}%` }}
                          title={`${pt.date}: ${pt.count}`}
                        />
                        <span className="text-[10px] text-slate-400 font-mono">
                          {pt.date.slice(8)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Smart Actions Performance */}
            {analytics && analytics.smartActionStats.length > 0 && (
              <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424]">
                <h2 className="text-sm font-semibold mb-1">Smart Action Clicks</h2>
                <p className="text-xs text-slate-500 mb-4">
                  Privacy-minimised aggregate counts only — no personal identifiers or cross-site data stored.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-4 font-medium">Button</th>
                        <th className="py-2 pr-4 font-medium">Placements</th>
                        <th className="py-2 pr-4 font-medium text-right">Clicks</th>
                        <th className="py-2 font-medium text-right">CTR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                      {analytics.smartActionStats.map((stat) => (
                        <tr key={stat.actionId}>
                          <td className="py-3 pr-4 font-medium">{stat.internalName || stat.label}</td>
                          <td className="py-3 pr-4 text-slate-500 capitalize">
                            {stat.placements.length ? stat.placements.join(' · ') : 'None'}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">
                            {stat.analyticsEnabled ? stat.clicks : 'Off'}
                          </td>
                          <td className="py-3 text-right font-mono tabular-nums text-slate-500">
                            {stat.ctr !== null ? `${stat.ctr}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Field Summaries */}
            {analytics && (
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {analytics.fieldSummaries.map((sum) => (
                  <div
                    key={sum.fieldId}
                    className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424]"
                  >
                    <p className="text-sm font-semibold">{sum.label}</p>
                    <p className="text-xs text-slate-500 tabular-nums mt-0.5 mb-3">
                      {sum.answeredCount} answered
                      {sum.averageRating !== undefined ? ` · Avg ${sum.averageRating}` : ''}
                    </p>
                    {sum.options && (
                      <div className="flex flex-col gap-2">
                        {sum.options.map((opt) => (
                          <div key={opt.label} className="text-xs">
                            <div className="flex justify-between mb-1">
                              <span>{opt.label}</span>
                              <span className="font-mono tabular-nums text-slate-500">
                                {opt.count} ({opt.percentage}%)
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-blue-600 rounded-full"
                                style={{ width: `${opt.percentage}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Individual Submission Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="w-full max-w-lg bg-white dark:bg-[#0D1424] border-l border-slate-200 dark:border-slate-800 h-full flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold font-mono tabular-nums">
                  Submission #{selected.id}
                </h2>
                <p className="text-xs text-slate-500">
                  {new Date(selected.submittedAt).toLocaleString()} · Form v{selected.versionNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
              {fields.map((f) => (
                <div key={f.id} className="border-b border-slate-200/60 dark:border-slate-800/60 pb-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{f.label}</p>
                  <p className="text-sm text-slate-900 dark:text-slate-100 mt-1 break-words">
                    {formatCell(selected.answers[f.id])}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
