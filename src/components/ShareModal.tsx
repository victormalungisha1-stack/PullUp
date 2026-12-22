import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, MessageCircle, X } from 'lucide-react';
import type { FormRecord } from '../types/pullup.ts';

interface ShareModalProps {
  form: FormRecord;
  onClose: () => void;
  onOpenPublicPreview: (slug: string) => void;
}

export function ShareModal({ form, onClose, onOpenPublicPreview }: ShareModalProps) {
  const publicUrl = `${window.location.origin}/f/${form.slug}`;
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(publicUrl, {
      width: 360,
      margin: 2,
      color: { dark: '#0B1628', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [publicUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored in sandboxed clipboard
    }
  };

  const downloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `${form.slug}-qr.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `${form.title}\nRegister here: ${publicUrl}`,
  )}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Share & QR Code</h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[300px]">{form.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-5">
          {form.publishedVersionNumber === 0 && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
              This form is still a draft. Publish it from Creator Studio before sharing the link or QR code.
            </div>
          )}

          {/* QR Code encoding the stable public URL */}
          <div className="flex flex-col items-center gap-3 py-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for ${form.title}`}
                className="w-48 h-48 rounded-lg bg-white p-2"
              />
            ) : (
              <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-400">
                Generating QR...
              </div>
            )}
            <p className="text-[11px] text-slate-500 text-center max-w-xs">
              Encodes the stable public URL. Updating and republishing your form keeps this QR code working.
            </p>
            <button
              type="button"
              onClick={downloadQr}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-white dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              Download QR (PNG)
            </button>
          </div>

          {/* Public Link Copy */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Public form URL
            </span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={publicUrl}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {/* Action Shortcuts */}
          <div className="grid grid-cols-2 gap-2">
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              Share via WhatsApp
            </a>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPublicPreview(form.slug);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ExternalLink className="w-4 h-4" />
              Open public page
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
