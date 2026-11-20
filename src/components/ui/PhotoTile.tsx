import React from "react";
import { cn } from "../../lib/utils";
import { responsiveImageProps } from "../../lib/imageUrl";

/**
 * Photo-first card: the photograph is the card, a warm umber scrim rises from
 * the bottom, and the title sits bottom-left as a sans line over a serif
 * accent line ("Tourists Admiring / Ancient Ruins"). Used by every
 * destination / trip rail and bento grid on the home tab so they read as one
 * system.
 */

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800&q=60&auto=format&fit=crop";

const CJK = /[㐀-鿿]/;

/**
 * Splits a zh title such as "日本東京精選5日遊 全攻略" into the main line and
 * the trailing word, which becomes the serif accent line. Latin titles are
 * left whole: splitting an English sentence at its last space reads as a typo.
 */
export function splitTileTitle(title: string): [string, string | undefined] {
  const trimmed = title.trim();
  const cut = trimmed.lastIndexOf(" ");
  if (cut <= 0 || !CJK.test(trimmed)) return [trimmed, undefined];
  return [trimmed.slice(0, cut), trimmed.slice(cut + 1)];
}

export interface PhotoTileImage {
  widths: readonly number[];
  sizes: string;
  aspect?: number;
}

interface PhotoTileProps {
  image: string;
  imageAlt: string;
  imageSizing: PhotoTileImage;
  title: string;
  /** Second title line, set in the serif. Latin gets Sentient's real italic. */
  accent?: string;
  /** Plain meta text, top-left (e.g. "NRT · 5 Days"). */
  meta?: React.ReactNode;
  /** One bare action, top-right (e.g. a heart). */
  corner?: React.ReactNode;
  description?: string;
  descriptionLines?: 1 | 2 | 3;
  /** Action row at the very bottom. */
  actions?: React.ReactNode;
  onOpen?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  openLabel?: string;
  size?: "hero" | "tile";
  className?: string;
  imagePriority?: boolean;
}

export default function PhotoTile({
  image,
  imageAlt,
  imageSizing,
  title,
  accent,
  meta,
  corner,
  description,
  descriptionLines = 2,
  actions,
  onOpen,
  openLabel,
  size = "tile",
  className,
  imagePriority = false,
}: PhotoTileProps) {
  const isHero = size === "hero";
  const accentIsLatin = accent ? !CJK.test(accent) : false;

  return (
    <article
      className={cn(
        "group/tile relative isolate flex flex-col justify-between overflow-hidden rounded-[28px] bg-slate-950 text-left text-white",
        "shadow-[0_1px_0_0_rgb(255_255_255/0.06)_inset,0_6px_14px_-8px_rgb(41_28_18/0.45)]",
        className,
      )}
    >
      <img
        {...responsiveImageProps(image, imageSizing.widths, imageSizing.sizes, imageSizing.aspect)}
        alt={imageAlt}
        loading={imagePriority ? "eager" : "lazy"}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={(e) => {
          const img = e.currentTarget;
          img.onerror = null;
          img.removeAttribute("srcset");
          img.src = FALLBACK_IMAGE;
        }}
        className="absolute inset-0 -z-10 h-full w-full object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/tile:scale-[1.04] motion-reduce:transition-none"
      />
      {/* Warm umber scrim, bottom-up only: the photo dissolves into the panel. */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 -z-10",
          "bg-[linear-gradient(to_top,oklch(17%_0.03_48)_0%,oklch(17%_0.03_48/0.92)_22%,oklch(19%_0.035_52/0.62)_48%,oklch(22%_0.04_55/0.18)_74%,transparent_100%)]",
          isHero ? "h-[78%]" : "h-[88%]",
        )}
      />
      {/* Light top shade so the meta line reads on bright skies. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 bg-gradient-to-b from-black/30 to-transparent"
      />

      {onOpen && (
        <button
          type="button"
          onClick={onOpen}
          aria-label={openLabel ?? title}
          className="absolute inset-0 z-0 cursor-pointer rounded-[28px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70"
        />
      )}

      <div className="pointer-events-none relative z-10 flex items-start justify-between gap-3 p-4 pb-0">
        <div className="min-w-0 truncate text-[11px] font-medium leading-tight text-white/85 [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">
          {meta}
        </div>
        {corner && <div className="pointer-events-auto shrink-0">{corner}</div>}
      </div>

      <div className={cn("pointer-events-none relative z-10", isHero ? "p-5 pt-10" : "p-4 pt-8")}>
        <h3
          className={cn(
            "font-sans font-semibold leading-[1.2] tracking-[-0.01em] text-white",
            isHero ? "text-[19px] sm:text-[21px]" : "text-[15px]",
            "line-clamp-2",
          )}
        >
          {title}
        </h3>
        {accent && (
          <p
            className={cn(
              "mt-0.5 font-serif leading-[1.15] text-[oklch(90%_0.035_70)] [font-synthesis:none]",
              accentIsLatin ? "italic" : "font-medium",
              isHero ? "text-[24px] sm:text-[26px]" : "text-[19px]",
            )}
          >
            {accent}
          </p>
        )}
        {description && (
          <p
            className={cn(
              "mt-2 text-[12px] leading-relaxed text-white/70",
              descriptionLines === 1 && "line-clamp-1",
              descriptionLines === 2 && "line-clamp-2",
              descriptionLines === 3 && "line-clamp-3",
            )}
          >
            {description}
          </p>
        )}
        {actions && <div className="pointer-events-auto mt-3.5 flex gap-2">{actions}</div>}
      </div>
    </article>
  );
}

/** Capsule action used inside a PhotoTile. `solid` is the one primary action. */
export function TileAction({
  children,
  onClick,
  solid = false,
  active = false,
  ariaLabel,
  className,
}: {
  children: React.ReactNode;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  solid?: boolean;
  active?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={active || undefined}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      className={cn(
        "ios-press flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full px-3 text-[12px] font-semibold transition-colors duration-200",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
        solid || active
          ? "bg-[oklch(97%_0.01_80)] text-slate-900 hover:bg-white"
          : "bg-white/[0.12] text-white shadow-[inset_0_1px_0_0_rgb(255_255_255/0.08)] backdrop-blur-md hover:bg-white/[0.2]",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Bare heart in a frosted circle, the tile's single corner action. */
export function TileHeart({
  saved,
  onToggle,
  label,
}: {
  saved: boolean;
  onToggle: (e: React.MouseEvent<HTMLButtonElement>) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={saved}
      onClick={(e) => {
        e.stopPropagation();
        onToggle(e);
      }}
      className="ios-press flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.16] text-white backdrop-blur-md transition-colors hover:bg-white/[0.26] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
        <path
          d="M12 20.3s-7.6-4.5-7.6-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.6 2.7c0 5.7-7.6 10.2-7.6 10.2Z"
          fill={saved ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
