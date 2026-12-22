import React, { useEffect, useState } from 'react';
import type { PublicFormPayload, SmartActionPlacement } from '../types/pullup.ts';
import { FormRenderer } from './FormRenderer.tsx';

interface PublicFormPageProps {
  slug: string;
}

export function PublicFormPage({ slug }: PublicFormPageProps) {
  const [payload, setPayload] = useState<PublicFormPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/public/forms/${encodeURIComponent(slug)}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'This form is not available.');
        }
        if (active) {
          setPayload(data as PublicFormPayload);
          document.title = data.config.title || 'Registration Form';
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load form.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug]);

  const handleSubmit = async (answers: Record<string, unknown>) => {
    const res = await fetch(`/api/public/forms/${encodeURIComponent(slug)}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers }),
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || 'Could not save your response. Please try again.',
        fieldErrors: data.fieldErrors,
      };
    }
    return {
      ok: true,
      responseId: data.responseId,
    };
  };

  const handleActionClick = (actionId: string, placement: SmartActionPlacement) => {
    // Privacy-minimized aggregate click count; non-blocking fire-and-forget
    void fetch(`/api/public/forms/${encodeURIComponent(slug)}/actions/${encodeURIComponent(actionId)}/click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ placement }),
      keepalive: true,
    }).catch(() => {});
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300 text-sm">
        Loading form...
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#090E1A] text-slate-100 p-6 text-center">
        <h1 className="text-2xl font-semibold">Form unavailable</h1>
        <p className="text-sm text-slate-400 mt-2 max-w-md">
          {error || 'The link you opened may have been removed or is not yet published.'}
        </p>
      </div>
    );
  }

  if (!payload.isOpen) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-6 text-center"
        style={{
          background: `linear-gradient(${payload.config.design.backgroundGradientAngle}deg, ${payload.config.design.backgroundGradientFrom}, ${payload.config.design.backgroundGradientTo})`,
          fontFamily: `"${payload.config.design.fontFamily}", sans-serif`,
        }}
      >
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl text-slate-900">
          <p className="text-xs font-semibold text-slate-500 mb-2">
            {payload.config.design.organizationName}
          </p>
          <h1 className="text-2xl font-bold mb-2">{payload.config.title}</h1>
          <p className="text-sm text-slate-600 leading-relaxed">{payload.closedMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full flex flex-col">
      <FormRenderer
        config={payload.config}
        mode="public"
        onSubmitAnswers={handleSubmit}
        onActionClick={handleActionClick}
      />
    </div>
  );
}
