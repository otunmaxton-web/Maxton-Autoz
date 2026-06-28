"use client";

import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/**
 * Lightbox-style image gallery for the service detail page.
 *
 * - Renders a hero image (first item) + a thumbnail strip below.
 * - Clicking any thumbnail opens a full-screen lightbox with prev/next arrows.
 * - Pure client component; SSR-friendly via dynamic import boundary (it's used
 *   from a server component that simply renders <ServiceGallery .../>).
 *
 * If only one image is provided we still render it but skip the thumb strip.
 */
export default function ServiceGallery({
  hero,
  images,
  alt,
}: {
  hero: string;
  images: string[];
  alt: string;
}) {
  const allImages = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const u of [hero, ...images]) {
      if (u && !seen.has(u)) {
        seen.add(u);
        out.push(u);
      }
    }
    return out;
  }, [hero, images]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [lightbox, setLightbox] = useState(false);

  if (allImages.length === 0) return null;

  const active = allImages[activeIdx];
  const next = () => setActiveIdx((i) => (i + 1) % allImages.length);
  const prev = () => setActiveIdx((i) => (i - 1 + allImages.length) % allImages.length);

  return (
    <div data-testid="service-gallery">
      {/* Hero */}
      <button
        type="button"
        onClick={() => setLightbox(true)}
        aria-label="Open image gallery"
        className="block w-full overflow-hidden rounded-2xl shadow-card focus:outline-none focus:ring-2 focus:ring-gold"
      >
        <img
          src={active}
          alt={alt}
          loading="lazy"
          className="h-[260px] md:h-[420px] w-full object-cover transition-transform hover:scale-[1.02]"
        />
      </button>

      {/* Thumb strip */}
      {allImages.length > 1 ? (
        <div className="mt-3 grid grid-cols-5 gap-2">
          {allImages.slice(0, 10).map((u, i) => (
            <button
              key={u + i}
              type="button"
              onClick={() => setActiveIdx(i)}
              aria-label={`Show image ${i + 1}`}
              aria-current={i === activeIdx}
              className={`overflow-hidden rounded-md ring-1 focus:outline-none focus:ring-2 focus:ring-gold ${
                i === activeIdx ? "ring-gold ring-2" : "ring-ink-100"
              }`}
            >
              <img src={u} alt="" loading="lazy" className="h-14 w-full object-cover" />
            </button>
          ))}
        </div>
      ) : null}

      {/* Lightbox */}
      {lightbox ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setLightbox(false)}
        >
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setLightbox(false); }}
            aria-label="Close gallery"
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X size={20} />
          </button>
          {allImages.length > 1 ? (
            <>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); prev(); }}
                aria-label="Previous image"
                className="absolute left-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <ChevronLeft size={24} />
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); next(); }}
                aria-label="Next image"
                className="absolute right-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <ChevronRight size={24} />
              </button>
            </>
          ) : null}
          <img
            src={active}
            alt={alt}
            className="max-h-[88vh] max-w-[92vw] rounded-lg object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}
    </div>
  );
}
