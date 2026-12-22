import React, { useState } from 'react';
import { ArrowRight, Check, Layers, MousePointerClick, QrCode } from 'lucide-react';
import {
  CONFERENCE_HERO_IMAGE,
  FELLOWSHIP_HERO_IMAGE,
  WORKSHOP_HERO_IMAGE,
} from '../lib/templates.ts';

interface LandingPageProps {
  onSignIn: () => Promise<void>;
  authError?: string | null;
}

export function LandingPage({ onSignIn, authError }: LandingPageProps) {
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090E1A] text-slate-100 flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="w-full max-w-7xl mx-auto px-6 sm:px-8 h-20 flex items-center justify-between gap-8">
        <a
          href="/"
          className="text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Pull Up
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          <a href="#studio" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Studio
          </a>
          <a href="#smart-actions" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Smart Actions
          </a>
          <a href="#templates" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Templates
          </a>
          <a href="#responses" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Responses
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={signingIn}
            onClick={handleSignIn}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {signingIn ? 'Signing in...' : 'Open Workspace'}
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split — balanced heights */}
        <section className="w-full max-w-7xl mx-auto px-6 sm:px-8 pt-12 pb-20 lg:pt-16 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center gap-6">
              <p className="text-sm font-medium text-blue-400">
                Registration & Form Creation Platform
              </p>
              <h1
                className="font-bold tracking-tight text-white leading-[1.08]"
                style={{
                  fontSize: 'clamp(2.4rem, 4.4vw, 3.75rem)',
                  textWrap: 'balance',
                }}
              >
                Design branded forms with live preview and Smart Actions
              </h1>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                Build registration forms, event RSVPs, and surveys visually—without code. Publish stable links and QR codes, route respondents to WhatsApp or external pages after submission, and export clean response data.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleSignIn}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-white text-slate-950 hover:bg-slate-200 text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <span>{signingIn ? 'Connecting...' : 'Continue with Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {authError && (
                <p className="text-sm text-red-400 max-w-md" role="alert">
                  {authError}
                </p>
              )}

              <p className="text-xs text-slate-400 pt-1">
                Private multi-tenant workspaces · No respondent account required · CSV & Excel exports
              </p>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full min-h-[340px] lg:min-h-[460px] rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
                <img
                  src={FELLOWSHIP_HERO_IMAGE}
                  alt="ECZ UNZA Campus Fellowship registration backdrop"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#090E1A]/90 via-[#090E1A]/30 to-transparent" />
                <div className="absolute bottom-6 left-6 right-6 p-5 rounded-xl bg-white/95 text-slate-900 shadow-2xl">
                  <p className="text-xs font-medium text-blue-800">
                    Live Template Preview · ECZ UNZA Campus Fellowship
                  </p>
                  <p className="text-lg font-bold mt-1">
                    You are registered!
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    Confirmation Smart Action appears only after the response is saved to PostgreSQL.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold">
                      <Check className="w-3.5 h-3.5" />
                      Join our WhatsApp Group
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Strip */}
        <section
          id="studio"
          className="border-t border-slate-800/80 bg-[#0C1322] py-20"
        >
          <div className="max-w-7xl mx-auto px-6 sm:px-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              <div className="flex flex-col gap-3">
                <Layers className="w-5 h-5 text-blue-400" />
                <h2 className="text-lg font-semibold text-white">Easy & Advanced Studio</h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Start quickly with ready-made themes and plain-language controls, or switch to Advanced Mode for exact pixels, HEX colours, conditional logic, and motion timing.
                </p>
              </div>
              <div id="smart-actions" className="flex flex-col gap-3">
                <MousePointerClick className="w-5 h-5 text-blue-400" />
                <h2 className="text-lg font-semibold text-white">Smart Actions Placement</h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Add multiple custom buttons per form and choose whether each appears on the Welcome screen, During registration, on the Confirmation screen, or any combination.
                </p>
              </div>
              <div id="responses" className="flex flex-col gap-3">
                <QrCode className="w-5 h-5 text-blue-400" />
                <h2 className="text-lg font-semibold text-white">Stable QR & Safe Exports</h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Draft edits never alter a live form until published. Export responses to CSV or Excel with phone leading zeros preserved and formula injection neutralized.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Starter Templates Showcase */}
        <section id="templates" className="max-w-7xl mx-auto px-6 sm:px-8 py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Reusable starter templates
              </h2>
              <p className="text-sm text-slate-400 mt-2 max-w-xl">
                Every template creates an independent draft in your workspace. Customise fields, branding, and Smart Actions for your own audience.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                title: 'ECZ UNZA Campus Fellowship',
                meta: 'Fellowships & Churches · Multi-step',
                desc: 'Member intake, service department checkboxes with conditional “Other” logic, and post-save WhatsApp invitation.',
                img: FELLOWSHIP_HERO_IMAGE,
              },
              {
                title: 'Design & Leadership Summit',
                meta: 'Events & Conferences · Multi-step',
                desc: 'Attendee passes, session track selection, dietary requirements, and downloadable programme link.',
                img: CONFERENCE_HERO_IMAGE,
              },
              {
                title: 'Practical Design Workshop',
                meta: 'Workshops & Training · Single page',
                desc: 'Compact cohort intake featuring date picker, experience slider, and pre-workshop reading button.',
                img: WORKSHOP_HERO_IMAGE,
              },
            ].map((tpl) => (
              <article
                key={tpl.title}
                className="flex flex-col rounded-xl overflow-hidden border border-slate-800 bg-[#0D1424]"
              >
                <div className="h-44 overflow-hidden">
                  <img
                    src={tpl.img}
                    alt={tpl.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex flex-col flex-1 gap-2">
                  <p className="text-xs text-slate-400">{tpl.meta}</p>
                  <h3 className="text-base font-semibold text-white">{tpl.title}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed flex-1">{tpl.desc}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-8">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>Pull Up · Universal Registration & Form Platform</span>
          <span>Multi-tenant workspaces · Independent published branding</span>
        </div>
      </footer>
    </div>
  );
}
