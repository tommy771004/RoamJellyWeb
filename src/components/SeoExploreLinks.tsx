import { useTranslation } from 'react-i18next';
import { KNOWN_DESTINATIONS, KNOWN_ROUTES } from '../server/seo/cities';
import { HOLIDAY_YEARS } from '../server/seo/longWeekends';

// Plain <a href> links to the server-rendered SEO pages (/fly/, /trips/, ...).
// The home page is an SPA, so without these Google finds those pages only
// through the sitemap and leaves most of them "discovered, not indexed".
// Full page loads on purpose: the targets are not SPA routes.

const CHIP =
  'inline-block rounded-full border border-slate-200 bg-white/70 px-3.5 py-1.5 text-[13px] font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-white/30';
const HEADING = 'mb-2 text-[13px] font-black tracking-wide text-slate-500 dark:text-slate-400';

export default function SeoExploreLinks() {
  const { t } = useTranslation();
  const holidayYear = HOLIDAY_YEARS[HOLIDAY_YEARS.length - 1];

  const hubs = [
    { href: '/trips/', label: t('destination_trips') },
    { href: '/fly/', label: t('flight_search_trends') },
    { href: '/airport/', label: t('airport_transfers') },
    { href: '/guide/', label: t('travel_guides') },
    ...(holidayYear ? [{ href: `/holidays/${holidayYear}/`, label: `${holidayYear} ${t('long_weekends')}` }] : []),
  ];

  return (
    <nav aria-labelledby="home-explore-more" className="mt-section px-2 pb-6 text-left">
      <h2 id="home-explore-more" className="mb-4 text-2xl font-black tracking-tight text-slate-800 dark:text-white">
        {t('explore_more')}
      </h2>
      <div className="space-y-5">
        <section>
          <ul className="flex flex-wrap gap-2">
            {hubs.map((h) => (
              <li key={h.href}><a href={h.href} className={CHIP}>{h.label}</a></li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className={HEADING}>{t('explore_destinations')}</h3>
          <ul className="flex flex-wrap gap-2">
            {KNOWN_DESTINATIONS.map((d) => (
              <li key={d.slug}><a href={`/trips/${d.slug}/`} className={CHIP}>{d.displayName}</a></li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className={HEADING}>{t('explore_routes')}</h3>
          <ul className="flex flex-wrap gap-2">
            {KNOWN_ROUTES.map((r) => (
              <li key={r.slug}>
                <a href={`/fly/${r.slug}/`} className={CHIP}>{r.fromDisplay} → {r.toDisplay}</a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </nav>
  );
}
