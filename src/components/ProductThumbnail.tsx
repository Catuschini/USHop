import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

interface ProductThumbnailProps {
  src?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}

export const ProductThumbnail: React.FC<ProductThumbnailProps> = ({
  src,
  alt,
  size = 'sm',
  onClick,
}) => {
  const [failed, setFailed] = useState(false);
  const [fallbackSrc, setFallbackSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailed(false);
    setFallbackSrc(null);
  }, [src]);

  const effectiveSrc = fallbackSrc ?? src;

  const dims =
    size === 'lg'
      ? 'w-20 h-20'
      : size === 'md'
        ? 'w-14 h-14'
        : 'w-11 h-11';

  const hasValidImg = Boolean(
    effectiveSrc &&
      (effectiveSrc.startsWith('http') ||
        effectiveSrc.startsWith('/') ||
        effectiveSrc.startsWith('./') ||
        effectiveSrc.startsWith('data:image/')) &&
      !failed
  );

  const handleImageError = () => {
    if (!fallbackSrc && src && src.startsWith('/api/img-proxy?')) {
      try {
        const params = new URLSearchParams(src.split('?')[1] || '');
        const upstream = params.get('url');
        if (upstream && upstream.startsWith('http')) {
          setFallbackSrc(upstream);
          return;
        }
      } catch {
        // Fall through to placeholder
      }
    }
    setFailed(true);
  };

  const inner = hasValidImg ? (
    <img
      src={effectiveSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={handleImageError}
      className="w-full h-full object-contain p-0.5 bg-white"
    />
  ) : (
    <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400">
      <ImageIcon className="w-4 h-4" aria-hidden="true" />
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`Preview image for ${alt}`}
        className={`${dims} shrink-0 rounded-lg border border-slate-200 bg-white overflow-hidden hover:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600 transition-colors`}
      >
        {inner}
      </button>
    );
  }

  return (
    <div
      className={`${dims} shrink-0 rounded-lg border border-slate-200 bg-white overflow-hidden`}
    >
      {inner}
    </div>
  );
};
