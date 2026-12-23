import React, { useEffect, useMemo, useState } from 'react';

function buildCandidates(src, fallbackSrc) {
  const rawList = [src, fallbackSrc].filter(Boolean);
  const out = [];
  const add = (u) => {
    if (!u || typeof u !== 'string') return;
    const trimmed = u.trim();
    if (!trimmed || out.includes(trimmed)) return;
    out.push(trimmed);
  };

  for (const raw of rawList) {
    // Strip tracking query params like ?utm_source=... which can bypass CDN cache
    const clean = raw.includes('wikimedia.org') ? raw.split('?')[0] : raw;
    add(clean);
    if (clean.includes('thumb.wikimedia.org/wikipedia/commons/thumb/')) {
      add(clean.replace('thumb.wikimedia.org', 'upload.wikimedia.org'));
    } else if (clean.includes('upload.wikimedia.org/wikipedia/commons/thumb/')) {
      add(clean.replace('upload.wikimedia.org', 'thumb.wikimedia.org'));
    }
    if (clean !== raw) add(raw);
  }
  return out;
}

export default function ResilientImage({
  src,
  fallbackSrc,
  alt = '',
  className = '',
  loading = 'lazy',
  fallback = null,
}) {
  const candidates = useMemo(() => buildCandidates(src, fallbackSrc), [src, fallbackSrc]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [src, fallbackSrc]);

  if (candidates.length === 0 || idx >= candidates.length) {
    return fallback;
  }

  return (
    <img
      src={candidates[idx]}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setIdx((prev) => prev + 1)}
      className={className}
    />
  );
}
