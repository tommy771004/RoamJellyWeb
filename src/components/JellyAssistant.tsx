import { SPRING_SMOOTH, SPRING_SNAPPY, SPRING_BOUNCY } from '../lib/motionTokens';
import React, { useState, useEffect, useId, useRef } from 'react';
import { SearchComponent } from './ui/animated-glowing-search-bar';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Sparkles, X, Send, PlusCircle, Luggage, Loader2, ArrowUp } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { getOverlayTransition, getSheetMotion, subtlePressableClass } from '../lib/motionTokens';
import { useSheetDismiss } from '../lib/useSheetDismiss';
import { useModalAccessibility } from '../lib/useModalAccessibility';
import { suggestChatAssistantResponse } from '../lib/openrouterApi';
import { addFavorite, appendChecklist, fetchDirections, fetchItinerary, fetchTripInfo, fetchWeather, reverseGeocode } from '../lib/workflowApi';
import { getCategoryEmoji } from '../lib/categoryEmoji';
import { useTranslation } from "react-i18next";

import type { ItineraryNode, TripInfo } from '../types/workflow';
import { useSearchStore } from '../store/useSearchStore';
import { canSearchFlights, type AssistantAction, type AssistantMessage, type AssistantResponse, type FlightSearch, type WeatherRequest } from '../types/assistant';

const assistantAvatar = '🍮';

type ChatMessage = AssistantResponse & { id: string; role: 'assistant' | 'user'; trip?: Pick<TripInfo, 'id' | 'name'> };

export default function JellyAssistant({ available }: { available: boolean }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: '1', role: 'assistant', suggestedType: 'none', text: '嗨，我是 Jelly 旅遊助理。可以問我機票、交通、當地時間、天氣，也可以一起規劃行程。' }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [packingStatus, setPackingStatus] = useState<Record<string, 'saving' | 'saved'>>({});

  const [manualCityFor, setManualCityFor] = useState<string>();
  const weather = useRef<WeatherRequest | undefined>(undefined);
  const currentCity = useRef<string | undefined>(undefined);
  const flight = useRef<Partial<FlightSearch>>({});
  const flightId = useRef<string | undefined>(undefined);
  const lastSubmitted = useRef(useSearchStore.getState().lastSubmittedSearch);
  const lastItineraryDay = useRef<{ tripId: string; day: number } | undefined>(undefined);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion() ?? false;
  const overlayTransition = getOverlayTransition(prefersReducedMotion);
  const sheetMotion = getSheetMotion(prefersReducedMotion);
  const { sheetProps, handleProps } = useSheetDismiss(() => setIsOpen(false));
  const sheetTitleId = useId();
  // Supplies the rest of the Dialog contract from docs/ui/Dialog and Sheet.md:
  // Escape-to-close, focus trap, focus restored to the launcher, body scroll
  // lock. This sheet previously had a drag gesture and a close button but none
  // of that — it was reachable only by pointer.
  const sheetRef = useModalAccessibility(() => setIsOpen(false), isOpen && available);

  const { showToast, activeTripId, userId, setActiveTab } = useAppStore();
  const isLoggedIn = !!userId;

  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const handleScroll = (e: Event) => {
      if (typeof window !== 'undefined') {
        const target = e.target as HTMLElement;
        if (target && target.scrollTop !== undefined) {
          setShowScrollTop(target.scrollTop > 200);
        } else {
          const scrolled = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
          setShowScrollTop(scrolled > 200);
        }
      }
    };
    // Capture phase is crucial because DOM scroll events do not bubble, 
    // and each tab in RoamJelly scrolls inside its own overflow-y-auto container.
    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', handleScroll, { capture: true });
  }, []);

  const handleScrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.documentElement.scrollTo({ top: 0, behavior: 'smooth' });
      document.body.scrollTo({ top: 0, behavior: 'smooth' });
      const rootEl = document.getElementById('root');
      if (rootEl) {
        rootEl.scrollTo({ top: 0, behavior: 'smooth' });
      }
      
      // Select and scroll any active inner overflow containers layout-wide
      const scrollableElements = document.querySelectorAll('.overflow-y-auto, .overflow-y-scroll, [class*="overflow-y"]');
      scrollableElements.forEach((el) => {
        if (el.scrollTop > 0) {
          el.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const appendReply = (response: AssistantResponse, trip?: ChatMessage['trip']) => {
    setMessages((prev) => [...prev, { ...response, trip, id: crypto.randomUUID(), role: 'assistant' }]);
  };

  const showForecast = async (request: WeatherRequest, location: string | { lat: number; lng: number }, city: string) => {
    const contextCity = typeof location === 'string' ? city : currentCity.current;
    weather.current = { ...request, city: contextCity };
    const forecast = await fetchWeather(location).catch(() => null);
    if (!forecast?.daily?.length) {
      appendReply({ text: `目前無法取得「${city}」的天氣。你可以重試或輸入另一個城市。`, suggestedType: 'none', weather: { ...request, city } });
      return;
    }

    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: forecast.timezone || 'UTC' }).format(new Date());
    const tomorrow = new Date(`${today}T00:00:00Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const date = request.date === 'tomorrow'
      ? tomorrow.toISOString().slice(0, 10)
      : !request.date || request.date === 'today' ? today : request.date;
    const endDate = request.endDate && request.endDate >= date ? request.endDate : date;
    weather.current = { ...request, city: contextCity, date, endDate };
    const days = forecast.daily.filter((day) => day.date >= date && day.date <= endDate);
    const period = date === endDate ? date : `${date} ～ ${endDate}`;
    const available = `可查日期為 ${forecast.daily[0].date} ～ ${forecast.daily.at(-1)?.date}。`;
    // One day: the heading already has the date. Several days: short M/D per line.
    const summary = days.map((day) => {
      const reading = `${day.temp_min}–${day.temp_max}°C・降雨 ${day.rain_prob}%`;
      return date === endDate ? reading : `${Number(day.date.slice(5, 7))}/${Number(day.date.slice(8, 10))}  ${reading}`;
    }).join('\n');
    const coverage = days[0]?.date === date && days.at(-1)?.date === endDate ? '' : `
部分日期超出預報範圍。${available}`;
    const time = forecast.fetchedAt
      ? `
資料時間 ${new Date(forecast.fetchedAt).toLocaleTimeString('zh-TW', { timeZone: forecast.timezone, hour: '2-digit', minute: '2-digit', hour12: false })}`
      : '';
    appendReply({
      text: days.length ? `${city}｜${period}
${summary}${coverage}${time}` : `${city}｜${period}
這段日期超出預報範圍。${available}`,
      suggestedType: 'none',
      forecast: { city, date, endDate, forecast },
    });
  };

  const lookupLocation = async (request?: WeatherRequest) => {
    if (isTyping) return;
    setIsTyping(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('Geolocation unavailable'));
          return;
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000, maximumAge: 60_000 });
      });
      const { latitude, longitude } = position.coords;
      const lat = Number(latitude.toFixed(2));
      const lng = Number(longitude.toFixed(2));
      const city = await reverseGeocode(lat, lng).catch(() => undefined);
      if (city) currentCity.current = city;
      if (request) {
        await showForecast(request, { lat, lng }, city || '目前位置');
      } else {
        appendReply(city
          ? { text: `你目前約在 ${city}。`, suggestedType: 'none', weather: { city, date: 'today' } }
          : { text: '目前無法判斷所在區域。你可以輸入城市繼續。', suggestedType: 'none', location: true });
      }
    } catch {
      appendReply({ text: '目前無法取得定位。你可以重試或手動輸入城市。', suggestedType: 'none', location: !request, weather: request });
    } finally {
      setIsTyping(false);
    }
  };

  const lookupCity = async (city: string, request?: WeatherRequest) => {
    if (!city.trim() || isTyping) return;
    setManualCityFor(undefined);
    setIsTyping(true);
    try {
      const name = city.trim();
      if (request) await showForecast({ ...request, currentLocation: false }, name, name);
      else {
        currentCity.current = name;
        appendReply({ text: `已使用你輸入的所在地 ${name}。`, suggestedType: 'none', weather: { city: name, date: 'today' } });
      }
    } finally {
      setIsTyping(false);
    }
  };

  const resolveRoute = async (tripId: string, day: number, route: NonNullable<Extract<AssistantAction, { type: 'itinerary' }>['route']>) => {
    const nodes: ItineraryNode[] = await fetchItinerary(tripId, { day });
    const ordered = [...nodes].sort((a, b) => a.time.localeCompare(b.time));
    const from = ordered.find((node) => route.from ? node.title.includes(route.from) : node.category === 'hotel');
    const to = ordered.find((node, index) => route.to ? node.title.includes(route.to) :
      from && index > ordered.indexOf(from) && node.category !== 'hotel' && node.category !== 'transport');
    if (!from || !to || from === to) {
      return `第 ${day} 天找不到兩個對應的行程地點。請告訴我出發地和目的地的行程名稱。`;
    }
    if (from.lat == null || from.lng == null || to.lat == null || to.lng == null) {
      return `${from.title} → ${to.title} 的行程地點缺少座標，可以先開地圖查看。`;
    }
    const duration = await fetchDirections(from.lng, from.lat, to.lng, to.lat);
    return duration == null
      ? `暫時無法取得 ${from.title} → ${to.title} 的路線時間。`
      : `${from.title} → ${to.title}，預估開車約 ${duration} 分鐘。`;
  };

  const handleSend = async (text: string = inputValue) => {
    if (!text.trim() || isTyping) return;

    const history: AssistantMessage[] = messages.map((message) => ({
      role: message.role,
      content: message.text,
    }));
    const submitted = useSearchStore.getState().lastSubmittedSearch;
    if (submitted && submitted !== lastSubmitted.current) {
      flight.current = submitted;
      lastSubmitted.current = submitted;
    }

    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'user', text, suggestedType: 'none' }]);
    setInputValue('');
    setIsTyping(true);

    try {
      const dayText = text.match(/第\s*(\d{1,3}|[一二三四五六七八九十])\s*天/)?.[1];
      const day = dayText ? (Number(dayText) || '一二三四五六七八九十'.indexOf(dayText) + 1)
        : /那天|當天|下一站|行程地圖/.test(text) && lastItineraryDay.current?.tripId === activeTripId
          ? lastItineraryDay.current?.day : undefined;
      const [trip, dayNodes] = await Promise.all([
        activeTripId ? fetchTripInfo(activeTripId).catch(() => null) : null,
        activeTripId && day ? fetchItinerary(activeTripId, { day }) : [],
      ]);
      const itineraryDay = day && Array.isArray(dayNodes) ? {
        day,
        stops: (dayNodes as ItineraryNode[]).slice(0, 20).map(({ title, time, category }) => ({ title, time, category })),
      } : undefined;
      const response = await suggestChatAssistantResponse(text, history, {
        trip: trip ? { name: trip.name, destination: trip.destination, days: trip.days, startDate: trip.startDate, endDate: trip.endDate } : undefined,
        flight: flight.current,
        flightId: flightId.current,
        weather: weather.current,
        currentCity: currentCity.current,
        itineraryDay,
      });
      if (response.flight) {
        flight.current = response.flight;
        flightId.current = response.flightId;
      }
      if (response.weather?.city && !response.weather.currentLocation) {
        await showForecast(response.weather, response.weather.city, response.weather.city);
      } else if (response.weather?.currentLocation && currentCity.current) {
        await showForecast(response.weather, currentCity.current, currentCity.current);
      } else {
        const targetTrip = trip && activeTripId ? { id: activeTripId, name: trip.name } : undefined;
        const action = response.action;
        if (action?.type === 'itinerary') {
          if (!targetTrip) response.text = '請先選擇一趟行程，我才能查看指定日期或路線。';
          else if (action.day > trip.days) response.text = `「${targetTrip.name}」目前只有 ${trip.days} 天。你想查看哪一天？`;
          else {
            lastItineraryDay.current = { tripId: targetTrip.id, day: action.day };
            if (action.route) response.text = await resolveRoute(targetTrip.id, action.day, action.route);
          }
          if (!targetTrip || action.day > trip.days) response.action = undefined;
        } else if (action?.type === 'expense' && action.people && action.currency) {
          const share = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 2 }).format(action.amount / action.people);
          response.text = `${action.amount.toLocaleString()} ${action.currency} ÷ ${action.people} 人，每人約 ${share} ${action.currency}。`;
        }
        appendReply(response, targetTrip);
      }
    } catch (error) {
      console.error(error);
      setMessages((prev) => [...prev, {
        id: crypto.randomUUID(),
        role: 'assistant',
        text: '目前無法取得助理回覆。請稍後重試，或直接開啟首頁查票。',
        suggestedType: 'none',
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  const openFlightSearch = (form: Partial<FlightSearch>, id?: string) => {
    useSearchStore.getState().openAssistantSearch(form, id);
    setIsOpen(false);
    setActiveTab('home');
  };

  const openAssistantAction = (action: AssistantAction, trip?: ChatMessage['trip']) => {
    if (action.type === 'plan') {
      useAppStore.setState({ assistantPlan: action.plan });
      setActiveTab('ai_form');
    } else if (trip) {
      if (action.type === 'itinerary') {
        useAppStore.setState({ activeTripId: trip.id, assistantItinerary: { tripId: trip.id, day: action.day, map: action.map } });
        setActiveTab('itinerary');
      } else {
        useAppStore.setState({ activeTripId: trip.id, assistantWeather: undefined, assistantExpense: { ...action, tripId: trip.id } });
        setActiveTab('tools');
      }
    }
    setIsOpen(false);
  };

  const handleImportPackingList = async (message: ChatMessage) => {
    if (!message.trip || !message.packingList?.length || packingStatus[message.id]) return;
    setPackingStatus((prev) => ({ ...prev, [message.id]: 'saving' }));
    try {
      await appendChecklist(message.trip.id, message.packingList);
      setPackingStatus((prev) => ({ ...prev, [message.id]: 'saved' }));
      showToast(`行李清單已加入「${message.trip.name}」。`, 'success');
    } catch {
      setPackingStatus((prev) => {
        const next = { ...prev };
        delete next[message.id];
        return next;
      });
      showToast('匯入行李清單失敗，請稍後再試。', 'warning');
    }
  };

  const handleAddActivityToFavorite = async (tripId: string | undefined, title: string, category: string) => {
    if (!tripId) {
      showToast('請建立或選擇一個行程，才能收藏熱門活動喔！', 'warning');
      return;
    }
    try {
      const emoji = getCategoryEmoji(category);
      const res = await addFavorite(tripId, title, emoji);
      if (res?.error) {
        showToast(res.error, 'warning');
      } else {
        showToast(`🎉 已成功收藏「${title}」至您的儲存景點！`, 'success');
      }
    } catch (err) {
      console.error(err);
      showToast('收藏失敗，請稍後再試。', 'warning');
    }
  };

  if (!available) return null;

  return (
    <>
      {/* Scroll To Top Button */}
      <AnimatePresence>
        {!isOpen && showScrollTop && (
          <motion.button
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 15, scale: 0.8 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 15, scale: 0.8 }}
            transition={prefersReducedMotion ? { duration: 0.16 } : SPRING_BOUNCY}
            onClick={handleScrollToTop}
            className={`fixed bottom-[160px] right-5 z-40 flex h-[3.25rem] w-[3.25rem] items-center justify-center rounded-2xl border border-slate-200/80 bg-white/95 text-slate-700 shadow-md backdrop-blur-md focus-visible:outline-none focus:ring-4 focus:ring-fuchsia-400/50 dark:border-white/10 dark:bg-slate-900/95 dark:text-slate-200 sm:right-6 sm:bottom-[172px] sm:h-14 sm:w-14 ${subtlePressableClass}`}
            aria-label={t('str_10f956ba')}
            id="scroll-to-top-btn"
          >
            <ArrowUp size={22} className="text-slate-600 dark:text-slate-200 animate-pulse" strokeWidth={2.5} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Floating Action Button */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.8 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.8 }}
            transition={prefersReducedMotion ? { duration: 0.16 } : SPRING_BOUNCY}
            onClick={() => setIsOpen(true)}
            className={`fixed bottom-[96px] right-5 z-40 flex h-[3.25rem] w-[3.25rem] items-center justify-center rounded-2xl border border-white/20 bg-gradient-to-tr from-sky-500 via-fuchsia-500 to-orange-400 shadow-[0_12px_28px_rgba(14,165,233,0.32)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-fuchsia-400/60 sm:right-6 sm:h-14 sm:w-14 ${subtlePressableClass}`}
            aria-label={t('str_19b57e0f')}
            id="jelly-ai-assistant-btn"
          >
            <div className="absolute inset-[1px] rounded-[14px] bg-gradient-to-br from-white/22 to-transparent opacity-80 animate-pulse" />
            <Sparkles size={24} className="text-white relative z-10" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Sheet Backdrop */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={overlayTransition}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-slate-900/32 backdrop-blur-[6px] z-sheet"
            id="jelly-ai-backdrop"
          />
        )}
      </AnimatePresence>

      {/* Chat Sheet Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={sheetRef}
            initial={sheetMotion.initial}
            animate={sheetMotion.animate}
            exit={sheetMotion.exit}
            transition={sheetMotion.transition}
            {...sheetProps}
            role="dialog"
            aria-modal="true"
            aria-labelledby={sheetTitleId}
            tabIndex={-1}
            className="fixed inset-0 z-sheet-above flex h-[100dvh] w-full flex-col overflow-hidden bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(255,250,251,0.94),rgba(241,248,255,0.92))] pt-[env(safe-area-inset-top,0px)] overscroll-contain dark:bg-black/80"
            style={{ backdropFilter: 'blur(30px)', WebkitBackdropFilter: 'blur(30px)' }}
            id="jelly-ai-sheet"
          >
            {/* Compact header: also the swipe-down surface, so no separate grab handle row. */}
            <div
              {...handleProps}
              className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-white/60 py-1 pl-4 pr-2 dark:border-white/5 dark:bg-black/40"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-sky-500 to-orange-400 text-base shadow-inner">
                  {assistantAvatar}
                </div>
                <h3 id={sheetTitleId} className="truncate text-[15px] font-black tracking-[-0.03em] text-slate-800 dark:text-white">{t('str_81415cf')}</h3>
                <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-sky-600 dark:text-sky-400">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10b981]" aria-hidden="true" />
                  {t('str_63e3164e')}
                </span>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                aria-label={t('str_21499df3')}
                id="jelly-ai-close-btn"
                className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-100/50 dark:bg-white/10 text-slate-500 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-white/20 ios-press transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400/60"
              >
                <X size={20} />
              </button>
            </div>

            {/* Messages Area */}
            {!isLoggedIn ? (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center select-none">
                <div className="w-16 h-16 bg-gradient-to-tr from-sky-500 via-fuchsia-500 to-orange-400 rounded-full flex items-center justify-center text-3xl mb-4 border border-white shadow-xl animate-bounce" style={{ animationDuration: '4s' }}>
                  🍮
                </div>
                <h3 className="text-[17px] font-black text-slate-800 dark:text-white mb-2">
                  {t('str_5df3ed9c')}</h3>
                <p className="text-[13.5px] font-semibold text-slate-500 dark:text-slate-400 leading-relaxed mb-6 max-w-[280px] sm:max-w-sm">
                  {t('str_5c6e1344')}</p>
                <button
                  onClick={() => {
                    setIsOpen(false);
                    window.dispatchEvent(new CustomEvent('open-login'));
                  }}
                  className="px-6 py-2.5 rounded-full bg-gradient-to-r from-sky-700 via-fuchsia-500 to-orange-700 text-white font-black text-[13.5px] shadow-[0_8px_20px_rgba(14,165,233,0.25)] hover:shadow-[0_10px_24px_rgba(14,165,233,0.35)] ios-press transition-all outline-none focus:ring-2 focus:ring-fuchsia-400"
                >
                  {t('str_4b99fd4e')}</button>
              </div>
            ) : (
              <>
                <div className="flex flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 scrollbar-hide">
                  {messages.map((message) => (
                    <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      {message.role === 'assistant' && (
                        <div className="mr-2 mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-sky-500 to-orange-400 text-[14px] shadow-sm">
                          {assistantAvatar}
                        </div>
                      )}
                      <div className={`max-w-[85%] flex flex-col gap-2 ${message.role === 'user' ? 'items-end' : 'items-start'}`}>
                        <div className={`rounded-[22px] px-4 py-3 shadow-[0_4px_16px_rgba(0,0,0,0.03)] ${
                          message.role === 'user'
                            ? 'rounded-tr-sm bg-gradient-to-br from-sky-600 to-orange-600 text-white shadow-[0_8px_20px_rgba(14,165,233,0.18)]'
                            : 'rounded-tl-sm border border-white/60 bg-white/94 text-slate-800 dark:border-white/5 dark:bg-white/10 dark:text-white'
                        }`}>
                          <p className="text-[14px] font-semibold leading-[1.62] tracking-normal whitespace-pre-wrap">{message.text}</p>
                        </div>

                        {message.flight && (
                          <div className="w-full space-y-2 rounded-2xl border border-sky-100 bg-sky-50 p-3 text-sm text-sky-950">
                            <p>{message.flight.from || '待填出發地'} → {message.flight.to || '待填目的地'}</p>
                            {message.flight.date && (
                              <p>{message.flight.date}{message.flight.returnDate ? ` ～ ${message.flight.returnDate}` : ''}{message.flight.tripType === 'roundtrip' ? '｜來回' : message.flight.tripType === 'oneway' ? '｜單程' : ''}</p>
                            )}
                            {message === messages.at(-1) && message.flight.to && !message.flight.from && (
                              <div className="flex flex-wrap gap-2">
                                {['桃園', '松山'].map((airport) => (
                                  <button key={airport} type="button" disabled={isTyping} onClick={() => void handleSend(`從${airport}出發`)} className="rounded-lg border border-sky-200 bg-white px-3 py-2">
                                    {airport}
                                  </button>
                                ))}
                              </div>
                            )}
                            <button type="button" onClick={() => openFlightSearch(message.flight!, message.flightId)} className="rounded-xl bg-sky-800 px-3 py-2 font-semibold text-white">
                              {canSearchFlights(message.flight) ? '到機票比價查詢' : '開啟機票比價表單'}
                            </button>
                          </div>
                        )}

                        {(message.location || message.weather || message.forecast) && (
                          <div className="flex flex-wrap gap-2 text-sm">
                            {message.forecast ? (
                              <button type="button" onClick={() => {
                                useAppStore.setState({ assistantWeather: message.forecast });
                                setIsOpen(false);
                                setActiveTab('tools');
                              }} className="rounded-xl bg-sky-800 px-3 py-2 font-semibold text-white">
                                在工具盒查看天氣
                              </button>
                            ) : message === messages.at(-1) ? (
                              <>
                                {message.weather?.city && !message.weather.currentLocation && (
                                  <button type="button" disabled={isTyping} onClick={() => void lookupCity(message.weather!.city!, message.weather)} className="rounded-xl border border-sky-200 px-3 py-2">
                                    查{message.weather.city}天氣
                                  </button>
                                )}
                                <button type="button" disabled={isTyping} onClick={() => void lookupLocation(message.weather)} className="rounded-xl border border-sky-200 px-3 py-2">使用目前位置</button>
                                <button type="button" onClick={() => setManualCityFor(message.id)} className="rounded-xl border border-sky-200 px-3 py-2">輸入城市</button>
                                {manualCityFor === message.id && (
                                  <form onSubmit={(event) => {
                                    event.preventDefault();
                                    void lookupCity(String(new FormData(event.currentTarget).get('city') ?? ''), message.weather);
                                  }} className="flex flex-wrap gap-2">
                                    <input autoFocus required name="city" maxLength={80} aria-label="城市或地標" placeholder="城市或地標" className="w-40 rounded-xl border border-slate-300 px-3 py-2" />
                                    <button disabled={isTyping} className="rounded-xl bg-sky-800 px-3 py-2 text-white">確認</button>
                                  </form>
                                )}
                              </>
                            ) : null}
                          </div>
                        )}

                        {message.action && (message.action.type === 'plan' || message.trip) && (
                          <button type="button" onClick={() => openAssistantAction(message.action!, message.trip)} className="rounded-xl bg-sky-800 px-3 py-2 text-sm font-semibold text-white">
                            {message.action.type === 'plan'
                              ? '開啟 AI 行程規劃'
                              : message.action.type === 'expense'
                                ? `帶入「${message.trip?.name}」記帳表單`
                                : message.action.map ? '查看行程地圖' : `查看第 ${message.action.day} 天行程`}
                          </button>
                        )}

                        {/* STRUCTURED RENDERER – packing list */}
                        {message.suggestedType === 'packing-list' && message.packingList && message.packingList.length > 0 && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="mt-2 w-full flex flex-col gap-3 rounded-[22px] border border-orange-100 bg-orange-50/45 p-3.5 shadow-sm"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 text-orange-900 text-[10px] font-black uppercase tracking-[0.18em]">
                                <Luggage size={13} className="text-orange-500" />
                                <span>{t('str_249f9d3')}</span>
                              </div>
                              <span className="text-[10px] bg-orange-100 text-orange-900 font-black px-2 py-0.5 rounded-full">
                                {message.packingList.length} {t('str_9805')}</span>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              {message.packingList.map((item, i) => (
                                <div key={i} className="flex items-center gap-2 rounded-[14px] bg-white border border-transparent hover:border-orange-200 px-3 py-2 shadow-[0_2px_6px_rgba(0,0,0,0.01)]">
                                  <div className="h-4.5 w-4.5 rounded-full border border-orange-200 flex items-center justify-center text-[10px] text-orange-700 font-extrabold bg-orange-50/30">
                                    {i + 1}
                                  </div>
                                  <span className="text-[12.5px] font-semibold text-slate-700">{item}</span>
                                </div>
                              ))}
                            </div>
                            {message.trip ? (
                              <button
                                onClick={() => void handleImportPackingList(message)}
                                disabled={Boolean(packingStatus[message.id])}
                                className="flex w-full items-center justify-center gap-2 rounded-[16px] bg-orange-700 hover:bg-orange-800 ios-press py-2.5 text-[12.5px] font-black text-white shadow-md shadow-orange-700/14 transition-all disabled:opacity-50"
                              >
                                {packingStatus[message.id] === 'saving' ? (
                                  <Loader2 size={15} className="animate-spin" />
                                ) : (
                                  <PlusCircle size={15} />
                                )}
                                {packingStatus[message.id] === 'saved' ? '已加入行李清單' : `加入「${message.trip.name}」行李清單`}</button>
                            ) : (
                              <p className="text-[11px] font-medium text-slate-500 text-center leading-tight">
                                {t('str_3e41c51a')}</p>
                            )}
                          </motion.div>
                        )}

                        {/* STRUCTURED RENDERER – activities */}
                        {message.suggestedType === 'activities' && message.activities && message.activities.length > 0 && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="mt-2 w-full flex flex-col gap-3 rounded-[22px] border border-purple-100 bg-purple-50/45 p-3.5 shadow-sm"
                          >
                            <div className="flex items-center gap-1.5 text-purple-900 text-[10px] font-black uppercase tracking-[0.18em]">
                              <Sparkles size={13} className="text-purple-500 animate-pulse" />
                              <span>{t('str_7eae016a')}</span>
                            </div>
                            <div className="flex flex-col gap-2.5">
                              {message.activities.map((act, i) => (
                                <div key={i} className="flex flex-col gap-1.5 rounded-[16px] border border-white bg-white p-3 shadow-[0_2px_8px_rgba(15,23,42,0.01)]">
                                  <div className="flex items-center justify-between">
                                    <span className="font-extrabold text-[12.5px] text-slate-800 flex items-center gap-1">
                                      <span>{getCategoryEmoji(act.category || 'landmark')}</span>
                                      <span>{act.title}</span>
                                    </span>
                                    {act.time && (
                                      <span className="font-mono text-[9px] font-extrabold text-slate-400 bg-slate-50 border border-slate-100 px-2.5 py-0.5 rounded">
                                        {act.time}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11.5px] text-slate-500 font-medium leading-[1.58]">{act.description}</p>
                                  {activeTripId && (
                                    <div className="flex justify-end pt-1">
                                      <button
                                        onClick={() => handleAddActivityToFavorite(message.trip?.id, act.title, act.category || 'landmark')}
                                        className="flex items-center gap-1 rounded-full bg-purple-100 hover:bg-purple-200 ios-press px-2.5 py-1 text-[10px] font-black text-purple-700 transition-all shadow-[0_1px_2px_rgba(0,0,0,0.01)]"
                                      >
                                        {t('str_4ef44329')}</button>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </div>
                    </div>
                  ))}

                  {isTyping && (
                    <div className="flex justify-start">
                      <div className="mr-2 mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-sky-500 to-orange-400 text-[14px] shadow-sm animate-spin">
                        {assistantAvatar}
                      </div>
                      <div className="flex items-center rounded-[20px] rounded-tl-sm border border-white/50 bg-white/90 px-4 py-3 text-slate-800 shadow-sm dark:border-white/5 dark:bg-white/10 dark:text-white">
                        <div className="flex gap-1.5 py-1">
                          <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0s' }} />
                          <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0.15s' }} />
                          <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0.3s' }} />
                        </div>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* Default Smart Suggestion Quick Actions */}
                {messages.length === 1 && !isTyping && (
                  <div className="flex flex-wrap gap-2 px-4 pb-3.5">
                    <button
                      onClick={() => handleSend('台北下雨天推薦去哪裡晃晃？有什麼室內活動嗎？')}
                      className="fluid-caption text-[11px] sm:text-[12.5px] rounded-xl border border-purple-200/90 bg-purple-50 hover:bg-purple-100 px-3.5 py-1.5 font-bold text-purple-700 transition-all ios-press whitespace-normal text-left break-words max-w-full"
                    >
                      {t('str_3b97e943')}</button>
                    <button
                      onClick={() => handleSend('幫我找出發去東京的直飛航班與機票比價')}
                      className="fluid-caption text-[11px] sm:text-[12.5px] rounded-xl border border-sky-200/90 bg-sky-50 hover:bg-sky-100 px-3.5 py-1.5 font-bold text-sky-700 transition-all ios-press whitespace-normal text-left break-words max-w-full"
                    >
                      {t('str_41723b20')}</button>
                    <button
                      onClick={() => handleSend('打包行李箱該帶什麼？幫我推薦打包清單')}
                      className="fluid-caption text-[11px] sm:text-[12.5px] rounded-xl border border-orange-200/90 bg-orange-50 hover:bg-orange-100 px-3.5 py-1.5 font-bold text-orange-700 transition-all ios-press whitespace-normal text-left break-words max-w-full"
                    >
                      {t('str_3b71c64b')}</button>
                    <button type="button" onClick={() => void handleSend('我這裡今天的天氣如何？')} className="rounded-xl border border-sky-200 px-3 py-2 text-xs font-semibold text-sky-800">查附近天氣</button>
                  </div>
                )}

                {/* Input Area */}
                <div className="border-t border-slate-100 bg-white/40 p-4 pb-[max(1rem,env(safe-area-inset-bottom,1rem))] dark:border-white/5 dark:bg-black/40">
                  <SearchComponent 
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) void handleSend();
                    }}
                    onSendClick={() => handleSend()}
                    sendDisabled={!inputValue.trim() || isTyping}
                    placeholder={t('str_22f41262')}
                  />
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
