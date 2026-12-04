import type { AssistantAction, AssistantPlan, AssistantWeather } from '../types/assistant';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ToastProps, ToastType } from '../components/JellyToast';

export interface RedirectModalState {
  isOpen: boolean;
  provider: string;
  affiliateUrl?: string;
  itemId: string;
  airline?: string;
  departure?: string;
  arrival?: string;
  arrivalDayOffset?: number;
  duration?: string;
  stops?: number;
  price?: number;
  currency?: string;
  emoji?: string;
}

interface AppStore {
  assistantWeather?: AssistantWeather;
  assistantPlan?: AssistantPlan;
  assistantItinerary?: { tripId: string; day: number; map: boolean };
  assistantExpense?: Extract<AssistantAction, { type: 'expense' }> & { tripId: string };
  activeTab: 'home' | 'itinerary' | 'tools' | 'ai_form' | 'ai_result';
  setActiveTab: (tab: 'home' | 'itinerary' | 'tools' | 'ai_form' | 'ai_result') => void;

  redirectModal: RedirectModalState;
  openRedirectModal: (data: Omit<RedirectModalState, 'isOpen'>) => void;
  closeRedirectModal: () => void;

  userId: string | null;
  setAuthenticated: (userId: string | null) => void;

  toasts: ToastProps[];
  /** `persistent` toasts stay until dismissed — use for actions the user must not miss. */
  showToast: (message: string, type?: ToastType, options?: { actionLabel?: string; onAction?: () => void; persistent?: boolean }) => void;
  removeToast: (id: string) => void;

  toastMessage: string | null;

  isNavVisible: boolean;
  setNavVisible: (visible: boolean) => void;

  activeTripId?: string;
  setActiveTripId: (id: string) => void;

  isOffline: boolean;
  setOffline: (offline: boolean) => void;
  isDarkMode: boolean;
  setDarkMode: (dark: boolean) => void;

  aiResult: any;
  setAiResult: (res: any) => void;

  notifications: Array<{ id: string; text: string; at: number }>;
  addNotification: (text: string) => void;
  clearNotifications: () => void;
}

export const useAppStore = create<AppStore>()(
  persist(
    (set) => ({
      activeTab: 'home',
      setActiveTab: (tab) => set({ activeTab: tab }),

      redirectModal: { isOpen: false, provider: '', itemId: '' },
      openRedirectModal: (data) => set({ redirectModal: { ...data, isOpen: true } }),
      closeRedirectModal: () => set((state) => ({ redirectModal: { ...state.redirectModal, isOpen: false } })),

      userId: null,
      setAuthenticated: (id) => set((state) => state.userId === id ? state : { userId: id, assistantWeather: undefined, assistantPlan: undefined, assistantItinerary: undefined, assistantExpense: undefined }),

      isOffline: false,
      setOffline: (offline) => set({ isOffline: offline }),

      isDarkMode: false,
      setDarkMode: (dark) => set({ isDarkMode: dark }),

      aiResult: null,
      setAiResult: (res) => set({ aiResult: res }),

      isNavVisible: true,
      setNavVisible: (visible) => set({ isNavVisible: visible }),

      notifications: [],
      addNotification: (text) => set((state) => ({
        notifications: [{ id: Math.random().toString(36).slice(2), text, at: Date.now() }, ...state.notifications].slice(0, 20),
      })),
      clearNotifications: () => set({ notifications: [] }),

      toastMessage: null,
      toasts: [],
      activeTripId: undefined,
      setActiveTripId: (id) => set({ activeTripId: id }),
      showToast: (message, type = 'info', options) => {
        const id = Math.random().toString(36).substring(2, 9);
        const { persistent, ...toastOptions } = options ?? {};
        set((state) => ({ toasts: [...state.toasts, { id, message, type, ...toastOptions }] }));
        if (persistent) return;
        setTimeout(() => {
          set((state) => ({ toasts: state.toasts.filter(t => t.id !== id) }));
        }, 4000);
      },
      removeToast: (id) => set((state) => ({ toasts: state.toasts.filter(t => t.id !== id) }))
    }),
    {
      name: 'app-store',
      partialize: (state) => ({ activeTripId: state.activeTripId, isDarkMode: state.isDarkMode }),
    }
  )
);
