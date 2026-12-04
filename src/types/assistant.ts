import type { TripInfo, WeatherData } from './workflow';

export interface FlightSearch {
  from: string;
  to: string;
  date: string;
  tripType: 'oneway' | 'roundtrip';
  returnDate: string;
}

export function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function canSearchFlights(form: Partial<FlightSearch>): boolean {
  return Boolean(form.from && form.to && form.date && isDateOnly(form.date) && (
    form.tripType === 'oneway' || (form.tripType === 'roundtrip' && form.returnDate &&
      isDateOnly(form.returnDate) && form.returnDate >= form.date)
  ));
}

export interface AssistantContext {
  trip?: Pick<TripInfo, 'name' | 'destination' | 'days' | 'startDate' | 'endDate'>;
  flight?: Partial<FlightSearch>;
  flightId?: string;
  weather?: WeatherRequest;
  currentCity?: string;
  itineraryDay?: { day: number; stops: Array<{ title: string; time: string; category?: string }> };
}

export interface WeatherRequest {
  city?: string;
  currentLocation?: boolean;
  date?: string;
  endDate?: string;
}

export interface AssistantWeather {
  city: string;
  date: string;
  endDate?: string;
  forecast: WeatherData;
}

export interface AssistantPlan {
  departure?: string;
  destination: string;
  days?: number;
  mustVisit?: string;
}

export type AssistantAction =
  | { type: 'plan'; plan: AssistantPlan }
  | { type: 'itinerary'; day: number; map: boolean; route?: { from?: string; to?: string } }
  | { type: 'expense'; title: string; amount: number; currency?: string; people?: number };

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantResponse {
  text: string;
  suggestedType: 'flights' | 'packing-list' | 'activities' | 'none';
  flight?: Partial<FlightSearch>;
  flightId?: string;
  weather?: WeatherRequest;
  location?: boolean;
  forecast?: AssistantWeather;
  action?: AssistantAction;
  packingList?: string[];
  activities?: Array<{
    title: string;
    time?: string;
    description: string;
    category?: string;
  }>;
}
