import React, { useEffect, useState } from 'react';
import { Image, ExternalLink, X, ZoomIn, ShieldCheck } from 'lucide-react';
import { Badge, SurfaceCard } from './ui/Primitives';
import ResilientImage from './ResilientImage';

export default function ImageGallery({ images, location }) {
  const [selectedImage, setSelectedImage] = useState(null);

  useEffect(() => {
    if (!selectedImage) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedImage(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedImage]);

  if (!images || images.length === 0) return null;

  const sourceSummary = Array.from(
    new Set(images.map((im) => im.source).filter(Boolean))
  ).join(' · ') || 'Wikimedia Commons';

  return (
    <SurfaceCard className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
          <Image className="w-4 h-4 text-cyan-500" />
          Verified Visual Gallery ({images.length})
        </h3>
        <Badge variant="success">
          <ShieldCheck className="w-3 h-3" />
          {sourceSummary}
        </Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {images.map((img, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setSelectedImage(img)}
            className="group relative rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100/70 dark:bg-slate-900/60 text-left transition-all hover:border-cyan-500/40"
          >
            <div className="h-40 overflow-hidden bg-slate-200 dark:bg-slate-900 relative">
              <ResilientImage
                src={img.thumbnail || img.url}
                fallbackSrc={img.url}
                alt={img.title || location}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                fallback={
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-1">
                    <Image className="w-5 h-5 opacity-70" />
                    <span className="text-[10px] font-medium">Preview unavailable</span>
                  </div>
                }
              />
              <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <ZoomIn className="w-6 h-6 text-white" />
              </div>
            </div>

            <div className="p-3 space-y-1">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{img.title}</h4>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                  {img.source || 'Wikimedia'}
                </span>
                <span className="truncate max-w-[120px]">{img.description || 'Verified Image'}</span>
              </div>
            </div>
          </button>
        ))}
      </div>

      {selectedImage && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedImage(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-elevated rounded-2xl max-w-2xl w-full overflow-hidden space-y-4 p-6 relative"
          >
            <button
              type="button"
              onClick={() => setSelectedImage(null)}
              aria-label="Close image preview"
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-200/70 dark:bg-slate-800 hover:text-cyan-500 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="rounded-xl overflow-hidden bg-slate-900 max-h-96 flex items-center justify-center">
              <ResilientImage
                src={selectedImage.url || selectedImage.thumbnail}
                fallbackSrc={selectedImage.thumbnail}
                alt={selectedImage.title}
                loading="eager"
                className="max-h-96 w-full object-contain"
              />
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {selectedImage.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">{selectedImage.description}</p>
              <div className="pt-3 flex items-center justify-between text-xs border-t border-slate-200 dark:border-slate-800">
                <span className="font-semibold text-slate-500">
                  Source: {selectedImage.source || 'Wikimedia Commons'}
                </span>
                <a
                  href={selectedImage.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 hover:bg-cyan-400 transition-colors"
                >
                  <span>View Original</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </SurfaceCard>
  );
}
