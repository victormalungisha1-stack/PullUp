import React, { useRef, useState } from 'react';
import { ImagePlus, Link2, Loader2, Trash2, Upload } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';

interface ImageUploadFieldProps {
  workspaceId: number;
  label: string;
  value: string;
  onChange: (url: string) => void;
  hint?: string;
  compact?: boolean;
  maxDimension?: number;
}

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const MAX_RAW_BYTES = 8 * 1024 * 1024; // 8 MB pre-compression limit

async function fileToOptimizedPayload(
  file: File,
  maxDimension: number,
): Promise<{ filename: string; mimeType: string; dataBase64: string }> {
  // Preserve animated GIFs as-is
  if (file.type === 'image/gif') {
    const dataUrl = await readAsDataURL(file);
    return {
      filename: file.name,
      mimeType: file.type,
      dataBase64: dataUrl.split(',')[1] || '',
    };
  }

  // Downscale large camera photos on a canvas for crisp, fast loading
  const img = await loadImageFromFile(file);
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const dataUrl = await readAsDataURL(file);
    return {
      filename: file.name,
      mimeType: file.type,
      dataBase64: dataUrl.split(',')[1] || '',
    };
  }

  ctx.drawImage(img, 0, 0, targetW, targetH);
  // Keep PNG for transparency (logos), convert large photos to high-quality JPEG
  const outMime = file.type === 'image/png' && file.size < 900_000 ? 'image/png' : 'image/jpeg';
  const outUrl = canvas.toDataURL(outMime, outMime === 'image/jpeg' ? 0.85 : undefined);
  return {
    filename: file.name,
    mimeType: outMime,
    dataBase64: outUrl.split(',')[1] || '',
  };
}

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Unsupported or corrupted image file.'));
    };
    img.src = url;
  });
}

export function ImageUploadField({
  workspaceId,
  label,
  value,
  onChange,
  hint = 'PNG, JPG, WebP, or GIF',
  compact = false,
  maxDimension = 1600,
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUrlFallback, setShowUrlFallback] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Please choose a PNG, JPG, WebP, or GIF image.');
      return;
    }
    if (file.size > MAX_RAW_BYTES) {
      setError('Image is too large (max 8 MB).');
      return;
    }

    setUploading(true);
    try {
      const payload = await fileToOptimizedPayload(file, maxDimension);
      const res = await authFetch(`/api/workspaces/${workspaceId}/assets`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      onChange(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload image.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-600 dark:text-slate-300">{label}</span>
        <button
          type="button"
          onClick={() => setShowUrlFallback((v) => !v)}
          className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-blue-500"
        >
          <Link2 className="w-3 h-3" />
          {showUrlFallback ? 'Hide URL' : 'Use URL'}
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="sr-only"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      {value ? (
        <div className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70">
          <img
            src={value}
            alt={label}
            referrerPolicy="no-referrer"
            className={`${
              compact ? 'w-10 h-10' : 'w-14 h-12'
            } rounded-md object-cover border border-slate-200/70 dark:border-slate-700 shrink-0 bg-white`}
          />
          <div className="flex-1 min-w-0 flex items-center gap-1.5">
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium hover:border-blue-500 disabled:opacity-60 whitespace-nowrap"
            >
              {uploading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Upload className="w-3 h-3" />
              )}
              {uploading ? 'Uploading...' : 'Replace'}
            </button>
            <button
              type="button"
              aria-label={`Remove ${label}`}
              onClick={() => onChange('')}
              className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`w-full flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed transition-colors ${
            compact ? 'py-2.5 px-2' : 'py-4 px-3'
          } ${
            dragOver
              ? 'border-blue-500 bg-blue-500/10'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-blue-500/70'
          }`}
        >
          {uploading ? (
            <div className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Uploading image...</span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                <ImagePlus className="w-3.5 h-3.5 text-blue-500" />
                <span>{compact ? 'Upload image' : 'Upload from device'}</span>
              </div>
              {!compact && (
                <span className="text-[11px] text-slate-400">
                  Drag & drop or click · {hint}
                </span>
              )}
            </>
          )}
        </button>
      )}

      {showUrlFallback && (
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://example.org/image.jpg"
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
        />
      )}

      {error && (
        <p className="text-[11px] text-red-500" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
