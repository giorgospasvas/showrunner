import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const hasWindow = typeof window !== 'undefined';

/** True when real Supabase keys are present in .env. */
export const isSupabaseConfigured = Boolean(url && anonKey);

const safeStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (!hasWindow) return null;
    return AsyncStorage.getItem(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (!hasWindow) return;
    await AsyncStorage.setItem(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (!hasWindow) return;
    await AsyncStorage.removeItem(key);
  },
};

/**
 * Supabase client with AsyncStorage-backed persistent sessions.
 * Null when unconfigured — callers fall back to local on-device accounts.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        storage: safeStorage,
        autoRefreshToken: hasWindow,
        persistSession: hasWindow,
        detectSessionInUrl: false,
      },
    })
  : null;
