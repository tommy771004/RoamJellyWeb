import React from "react";
import { PlaneTakeoff } from "lucide-react";
import type { SearchItem } from "../types/workflow";
import AirlineLogo from "./AirlineLogo";
import { useTranslation } from "react-i18next";
import ArrivalDayOffset from "./ArrivalDayOffset";
import { responsiveImageProps } from "../lib/imageUrl";
import { TileAction, TileHeart } from "./ui/PhotoTile";

// Destination metadata lookup by IATA code
const DEST_META: Record<
  string,
  {
    name: string;
    country: string;
    flag: string;
    tagline: string;
    image: string;
  }
> = {
  NRT: {
    name: "Tokyo",
    country: "Japan",
    flag: "🇯🇵",
    tagline: "Where tradition meets the future",
    image:
      "https://images.unsplash.com/photo-1542051841857-5f90071e7989?w=600&auto=format&fit=crop",
  },
  TYO: {
    name: "Tokyo",
    country: "Japan",
    flag: "🇯🇵",
    tagline: "Where tradition meets the future",
    image:
      "https://images.unsplash.com/photo-1542051841857-5f90071e7989?w=600&auto=format&fit=crop",
  },
  HND: {
    name: "Tokyo",
    country: "Japan",
    flag: "🇯🇵",
    tagline: "Where tradition meets the future",
    image:
      "https://images.unsplash.com/photo-1542051841857-5f90071e7989?w=600&auto=format&fit=crop",
  },
  KIX: {
    name: "Osaka",
    country: "Japan",
    flag: "🇯🇵",
    tagline: "Street food capital of Japan",
    image:
      "https://images.unsplash.com/photo-1590559899731-a382839e5549?w=600&auto=format&fit=crop",
  },
  OSA: {
    name: "Osaka",
    country: "Japan",
    flag: "🇯🇵",
    tagline: "Street food capital of Japan",
    image:
      "https://images.unsplash.com/photo-1590559899731-a382839e5549?w=600&auto=format&fit=crop",
  },
  ITM: {
    name: "Osaka",
    country: "Japan",
    flag: "🇯🇵",
    tagline: "Street food capital of Japan",
    image:
      "https://images.unsplash.com/photo-1590559899731-a382839e5549?w=600&auto=format&fit=crop",
  },
  FUK: {
    name: "Fukuoka",
    country: "Japan",
    flag: "🇯🇵",
    tagline: "Ramen city by the sea",
    image:
      "https://images.unsplash.com/photo-1658167864615-1fdd55c157c6?w=600&auto=format&fit=crop",
  },
  OKA: {
    name: "Okinawa",
    country: "Japan",
    flag: "🇯🇵",
    tagline: "Tropical paradise of East Asia",
    image:
      "https://images.unsplash.com/photo-1610971250019-f677bc1300be?w=600&auto=format&fit=crop",
  },
  CTS: {
    name: "Hokkaido",
    country: "Japan",
    flag: "🇯🇵",
    tagline: "Fresh seafood and winter wonderland",
    image:
      "https://images.unsplash.com/photo-1598176314960-249219ed5409?w=600&auto=format&fit=crop",
  },
  CDG: {
    name: "Paris",
    country: "France",
    flag: "🇫🇷",
    tagline: "City of Love and Light",
    image:
      "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=600&auto=format&fit=crop",
  },
  LHR: {
    name: "London",
    country: "UK",
    flag: "🇬🇧",
    tagline: "Royal history meets modern culture",
    image:
      "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=600&auto=format&fit=crop",
  },
  JFK: {
    name: "New York",
    country: "USA",
    flag: "🇺🇸",
    tagline: "The city that never sleeps",
    image:
      "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?w=600&auto=format&fit=crop",
  },
  SIN: {
    name: "Singapore",
    country: "Singapore",
    flag: "🇸🇬",
    tagline: "Garden city of Asia",
    image:
      "https://images.unsplash.com/photo-1525625293386-3f8f99389edd?w=600&auto=format&fit=crop",
  },
  BKK: {
    name: "Bangkok",
    country: "Thailand",
    flag: "🇹🇭",
    tagline: "City of temples and street food",
    image:
      "https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=600&auto=format&fit=crop",
  },
  HKG: {
    name: "Hong Kong",
    country: "HK",
    flag: "🇭🇰",
    tagline: "East meets West harbour city",
    image:
      "https://images.unsplash.com/photo-1536599018102-9f803c140fc1?w=600&auto=format&fit=crop",
  },
  ICN: {
    name: "Seoul",
    country: "Korea",
    flag: "🇰🇷",
    tagline: "K-culture and street food paradise",
    image:
      "https://images.unsplash.com/photo-1768007130605-e07bbcb26d02?w=600&auto=format&fit=crop",
  },
  SEL: {
    name: "Seoul",
    country: "Korea",
    flag: "🇰🇷",
    tagline: "K-culture and street food paradise",
    image:
      "https://images.unsplash.com/photo-1768007130605-e07bbcb26d02?w=600&auto=format&fit=crop",
  },
  TPE: {
    name: "Taipei",
    country: "Taiwan",
    flag: "🇹🇼",
    tagline: "Night markets and mountain getaways",
    image:
      "https://images.unsplash.com/photo-1470004914212-05527e49370b?w=600&auto=format&fit=crop",
  },
  DPS: {
    name: "Bali",
    country: "Indonesia",
    flag: "🇮🇩",
    tagline: "Island of Gods and surf",
    image:
      "https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=600&auto=format&fit=crop",
  },
  SYD: {
    name: "Sydney",
    country: "Australia",
    flag: "🇦🇺",
    tagline: "Harbour city and beach life",
    image:
      "https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?w=600&auto=format&fit=crop",
  },
  AMS: {
    name: "Amsterdam",
    country: "Netherlands",
    flag: "🇳🇱",
    tagline: "Canals, tulips and freedom",
    image:
      "https://images.unsplash.com/photo-1584003564911-a7a321c84e1c?w=600&auto=format&fit=crop",
  },
  BCN: {
    name: "Barcelona",
    country: "Spain",
    flag: "🇪🇸",
    tagline: "Gaudí's city by the sea",
    image:
      "https://images.unsplash.com/photo-1583422409516-2895a77efded?w=600&auto=format&fit=crop",
  },
};

const DEST_META_FALLBACK = {
  name: "Unknown",
  country: "",
  flag: "✈️",
  tagline: "A world waiting to be explored",
  image:
    "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?w=600&auto=format&fit=crop",
};

interface DestinationCardProps {
  flight: SearchItem;
  isSaved: boolean;
  onPress: () => void;
  onImportToTrip: (e: React.MouseEvent) => void;
  onToggleSave: (e: React.MouseEvent) => void;
}

/** Panel tone the photo dissolves into (warm umber, matches PhotoTile). */
const PANEL = "oklch(17% 0.03 48)";

export default function DestinationCard({
  flight,
  isSaved,
  onPress,
  onImportToTrip,
  onToggleSave,
}: DestinationCardProps) {
  const { t } = useTranslation();
  const providerName = flight.details?.airline || flight.provider;
  const rawDep = (flight.details?.depCode || "").toUpperCase().substring(0, 3);
  const rawArr = (flight.details?.arrCode || "").toUpperCase().substring(0, 3);
  const meta = DEST_META[rawArr] ?? DEST_META_FALLBACK;
  const title =
    meta.name !== "Unknown"
      ? meta.name
      : flight.title || rawArr || "Destination";
  const stopLabel =
    flight.details?.stops === 0 ? "直飛" : `${flight.details?.stops ?? 1} 轉`;
  const metaLine = [rawArr || "TYO", meta.country && `${meta.flag} ${meta.country}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <article
      className="group/dest relative isolate flex h-full w-[300px] flex-col overflow-hidden rounded-[28px] text-left text-white shadow-[0_1px_0_0_rgb(255_255_255/0.06)_inset,0_6px_14px_-8px_rgb(41_28_18/0.45)] xs:w-[330px] sm:w-full"
      style={{ backgroundColor: PANEL }}
    >
      {/* Whole-card tap target: opens the booking / clickout modal. */}
      <button
        type="button"
        onClick={onPress}
        className="absolute inset-0 z-0 cursor-pointer rounded-[28px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70"
        aria-label={`查看 ${title} 航班詳情`}
      />

      {/* Photo, dissolving into the panel below. */}
      <div className="pointer-events-none relative h-[196px] shrink-0 overflow-hidden">
        <img
          {...responsiveImageProps(meta.image, [360, 640], "(min-width: 640px) 33vw, 330px", 0.6)}
          alt={title}
          onError={(e) => {
            const img = e.currentTarget;
            img.onerror = null;
            img.removeAttribute("srcset");
            img.src = DEST_META_FALLBACK.image;
          }}
          referrerPolicy="no-referrer"
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/dest:scale-[1.04] motion-reduce:transition-none"
        />
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-[75%]"
          style={{
            background: `linear-gradient(to top, ${PANEL} 0%, oklch(17% 0.03 48 / 0.85) 25%, oklch(20% 0.035 52 / 0.45) 55%, transparent 100%)`,
          }}
        />
        <div aria-hidden className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/30 to-transparent" />

        <p className="absolute left-4 top-4 text-[11px] font-medium text-white/85 [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">
          {metaLine}
        </p>
        <div className="pointer-events-auto absolute right-3 top-3 z-10">
          <TileHeart
            saved={isSaved}
            onToggle={(e) => onToggleSave(e)}
            label={isSaved ? "取消收藏" : "收藏"}
          />
        </div>

        <div className="absolute inset-x-4 bottom-1">
          <h3 className="truncate pb-0.5 pr-1 font-serif text-[28px] italic leading-[1.15] text-[oklch(92%_0.03_72)]">
            {title}
          </h3>
          <p className="mt-1.5 truncate text-[12px] text-white/65">{meta.tagline}</p>
        </div>
      </div>

      {/* Flight panel */}
      <div className="pointer-events-none relative flex flex-1 flex-col gap-3.5 px-4 pb-4 pt-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <AirlineLogo
              providerName={providerName}
              className="h-5 w-5 shrink-0 rounded-full text-[8px]"
            />
            <span className="truncate text-[12px] font-medium text-white/80">{providerName}</span>
          </div>
          <p className="shrink-0 text-right">
            <span className="text-[11px] text-white/55">{t('str_cc84e')} </span>
            <span className="text-[15px] font-semibold tabular-nums text-[oklch(86%_0.07_62)]">
              {flight.currency} {flight.price.toLocaleString()}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-left">
            <p className="text-[19px] font-semibold leading-none tabular-nums">
              {flight.details?.departure || "09:00"}
            </p>
            <p className="mt-1 text-[11px] text-white/55">{rawDep || "TPE"}</p>
          </div>
          <div className="flex flex-1 flex-col items-center gap-1">
            <span className="text-[10.5px] text-white/60">{flight.details?.duration || "3h 15m"}</span>
            <span aria-hidden className="h-[2px] w-full rounded-full bg-white/15" />
            <span className="text-[10.5px] text-white/60">{stopLabel}</span>
          </div>
          <div className="text-right">
            <p className="text-[19px] font-semibold leading-none tabular-nums">
              {flight.details?.arrival || "12:15"}
              <ArrivalDayOffset offset={flight.details?.arrivalDayOffset} />
            </p>
            <p className="mt-1 text-[11px] text-white/55">{rawArr || "TYO"}</p>
          </div>
        </div>

        <div className="pointer-events-auto mt-auto flex gap-2">
          <TileAction onClick={(e) => onImportToTrip(e)}>
            <PlaneTakeoff size={13} strokeWidth={2.2} />
            {t('str_bb9ef')}
          </TileAction>
          <TileAction solid onClick={() => onPress()}>
            Explore
          </TileAction>
        </div>
      </div>
    </article>
  );
}
