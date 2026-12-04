import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { fetchUserPreferences, updateUserAiProfile } from '../lib/workflowApi';
import type { AiPreferenceProfile, SearchItem } from '../types/workflow';

import { canSearchFlights, type FlightSearch } from '../types/assistant';

export interface SearchFormState extends FlightSearch {
  // added region and destination for the advanced search
  region?: string;
  destination?: string;
  query?: string;
}

interface SearchStore {
  searchForm: SearchFormState;
  updateField: (field: keyof SearchFormState, value: string) => void;

  pendingAssistantSearch: 'prefill' | 'search' | null;
  openAssistantSearch: (flight: Partial<FlightSearch>, id?: string) => void;
  assistantSearch?: { id: string; original: Partial<FlightSearch> };
  lastSubmittedSearch: FlightSearch | null;
  results: SearchItem[];
  setResults: (results: SearchItem[]) => void;

  loading: boolean;
  setLoading: (loading: boolean) => void;

  searchError: 'timeout' | 'service' | null;
  setSearchError: (error: 'timeout' | 'service' | null) => void;

  savedItems: string[];
  toggleSave: (id: string) => void;

  trackedPrices: string[];
  toggleTrack: (id: string) => void;

  aiProfile: AiPreferenceProfile | null;
  saveAiProfile: (profile: AiPreferenceProfile) => Promise<void>;

  loadPreferences: () => Promise<void>;
}

export const useSearchStore = create<SearchStore>()(
  persist(
    (set, get) => ({
      searchForm: { from: '', to: '', date: '', tripType: 'oneway', returnDate: '' },
      updateField: (field, value) =>
        set((state) => ({ searchForm: { ...state.searchForm, [field]: value } })),

      pendingAssistantSearch: null,
      openAssistantSearch: (flight, id) => set({
        searchForm: {
          from: flight.from ?? '',
          to: flight.to ?? '',
          date: flight.date ?? '',
          returnDate: flight.returnDate ?? '',
          tripType: flight.tripType ?? 'oneway',
        },
        pendingAssistantSearch: canSearchFlights(flight) ? 'search' : 'prefill',
        assistantSearch: id ? { id, original: flight } : undefined,
        results: [],
        searchError: null,
      }),
      lastSubmittedSearch: null,
      results: [],
      setResults: (results) => set({ results }),

      loading: false,
      setLoading: (loading) => set({ loading }),

      searchError: null,
      setSearchError: (error) => set({ searchError: error }),

      savedItems: [],
      toggleSave: (id) => set((state) => ({
        savedItems: state.savedItems.includes(id)
          ? state.savedItems.filter(i => i !== id)
          : [...state.savedItems, id]
      })),

      trackedPrices: [],
      toggleTrack: (id) => set((state) => ({
        trackedPrices: state.trackedPrices.includes(id)
          ? state.trackedPrices.filter(i => i !== id)
          : [...state.trackedPrices, id]
      })),

      aiProfile: null,
      saveAiProfile: async (profile) => {
        const savedProfile = await updateUserAiProfile(profile);
        set({ aiProfile: savedProfile });
      },

      loadPreferences: async () => {
        try {
          const data = await fetchUserPreferences();
          set({
            savedItems: data?.saved_items ?? [],
            trackedPrices: data?.tracked_prices ?? [],
            aiProfile: data?.ai_profile ?? null,
          });
        } catch (error) {
          console.error('loadPreferences failed', error);
        }
      }
    }),
    {
      name: 'search-store',
      partialize: (state) => ({ searchForm: state.searchForm }),
    },
  ),
);
