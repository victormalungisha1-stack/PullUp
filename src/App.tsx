import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type { BrandKitRecord, FormRecord, WorkspaceSummary } from './types/pullup.ts';
import { LandingPage } from './components/LandingPage.tsx';
import { Dashboard } from './components/Dashboard.tsx';
import { CreatorStudio } from './components/CreatorStudio.tsx';
import { ResponsesView } from './components/ResponsesView.tsx';
import { ShareModal } from './components/ShareModal.tsx';
import { PublicFormPage } from './components/PublicFormPage.tsx';

function getPublicSlugFromPath(): string | null {
  const match = window.location.pathname.match(/^\/f\/([a-z0-9-]+)\/?$/i);
  return match ? match[1].toLowerCase() : null;
}

export default function App() {
  const [publicSlug, setPublicSlug] = useState<string | null>(() => getPublicSlugFromPath());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceSummary | null>(null);
  const [brandKits, setBrandKits] = useState<BrandKitRecord[]>([]);

  const [view, setView] = useState<'dashboard' | 'studio' | 'responses'>('dashboard');
  const [activeFormId, setActiveFormId] = useState<number | null>(null);
  const [activeFormRecord, setActiveFormRecord] = useState<FormRecord | null>(null);
  const [shareForm, setShareForm] = useState<FormRecord | null>(null);

  const [darkTheme, setDarkTheme] = useState(true);

  useEffect(() => {
    const html = document.documentElement;
    if (darkTheme) html.classList.add('dark');
    else html.classList.remove('dark');
  }, [darkTheme]);

  useEffect(() => {
    const onPop = () => setPublicSlug(getPublicSlugFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadAccount = useCallback(async () => {
    try {
      const res = await authFetch('/api/me');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load workspace.');
      const wsList: WorkspaceSummary[] = data.workspaces || [];
      setWorkspaces(wsList);
      setActiveWorkspace((prev) => {
        if (prev && wsList.some((w) => w.id === prev.id)) return prev;
        return wsList[0] ?? null;
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to connect to workspace.');
    }
  }, []);

  useEffect(() => {
    if (user && !publicSlug) {
      void loadAccount();
    }
  }, [user, publicSlug, loadAccount]);

  const loadBrandKits = useCallback(async () => {
    if (!activeWorkspace) return;
    try {
      const res = await authFetch(`/api/workspaces/${activeWorkspace.id}/brand-kits`);
      const data = await res.json();
      if (res.ok) setBrandKits(data.brandKits || []);
    } catch {
      // Non-fatal
    }
  }, [activeWorkspace]);

  useEffect(() => {
    if (activeWorkspace) void loadBrandKits();
  }, [activeWorkspace, loadBrandKits]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or blocked.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setWorkspaces([]);
    setActiveWorkspace(null);
    setView('dashboard');
  };

  const openPublicPreview = (slug: string) => {
    window.history.pushState({}, '', `/f/${slug}`);
    setPublicSlug(slug);
  };

  // Public respondent URL — zero account required
  if (publicSlug) {
    return <PublicFormPage slug={publicSlug} />;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#090E1A] text-slate-400 text-sm">
        Loading Pull Up...
      </div>
    );
  }

  if (!user) {
    return <LandingPage onSignIn={handleSignIn} authError={authError} />;
  }

  if (!activeWorkspace) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#090E1A] text-slate-300 text-sm p-6 text-center">
        <p>{authError || 'Preparing your Pull Up workspace...'}</p>
        {authError && (
          <button
            type="button"
            onClick={() => void loadAccount()}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      {view === 'studio' && activeFormId !== null ? (
        <CreatorStudio
          formId={activeFormId}
          workspaceId={activeWorkspace.id}
          brandKits={brandKits}
          onBack={() => setView('dashboard')}
          onOpenResponses={(form) => {
            setActiveFormRecord(form);
            setView('responses');
          }}
          onOpenShare={(form) => setShareForm(form)}
          onBrandKitSaved={() => void loadBrandKits()}
        />
      ) : view === 'responses' && activeFormRecord ? (
        <ResponsesView
          form={activeFormRecord}
          onBack={() => setView('dashboard')}
          onOpenStudio={(id) => {
            setActiveFormId(id);
            setView('studio');
          }}
        />
      ) : (
        <Dashboard
          userEmail={user.email || ''}
          userName={user.displayName || ''}
          workspaces={workspaces}
          activeWorkspace={activeWorkspace}
          brandKits={brandKits}
          darkTheme={darkTheme}
          onToggleTheme={() => setDarkTheme((d) => !d)}
          onSelectWorkspace={(ws) => {
            setActiveWorkspace(ws);
            setView('dashboard');
          }}
          onWorkspacesChanged={(list, selectId) => {
            setWorkspaces(list);
            const next = list.find((w) => w.id === selectId) ?? list[0];
            if (next) setActiveWorkspace(next);
          }}
          onOpenStudio={(id) => {
            setActiveFormId(id);
            setView('studio');
          }}
          onOpenResponses={(form) => {
            setActiveFormRecord(form);
            setView('responses');
          }}
          onOpenShare={(form) => setShareForm(form)}
          onRefreshBrandKits={() => void loadBrandKits()}
          onSignOut={() => void handleSignOut()}
        />
      )}

      {shareForm && (
        <ShareModal
          form={shareForm}
          onClose={() => setShareForm(null)}
          onOpenPublicPreview={openPublicPreview}
        />
      )}
    </>
  );
}
