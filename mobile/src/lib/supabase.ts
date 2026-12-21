import "react-native-url-polyfill/auto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import type { Database } from "@shared/types/database";

const CHUNK_SIZE = 1800;

/**
 * Encrypted SecureStore adapter with transparent chunking so Supabase JWT sessions
 * exceeding Android Keystore's ~2 KB per-entry limit stay fully encrypted at rest.
 */
const ChunkedSecureStoreAdapter = {
  async getItem(key: string): Promise<string | null> {
    try {
      const meta = await SecureStore.getItemAsync(`${key}.__chunks`);
      if (meta !== null) {
        const count = Number(meta);
        if (!Number.isInteger(count) || count <= 0) {
          return null;
        }
        const parts = await Promise.all(
          Array.from({ length: count }, (_, i) =>
            SecureStore.getItemAsync(`${key}.${i}`)
          )
        );
        if (parts.some((p) => p === null)) {
          return null;
        }
        return parts.join("");
      }
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    await this.removeItem(key);
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value);
      return;
    }

    const chunks: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK_SIZE) {
      chunks.push(value.slice(i, i + CHUNK_SIZE));
    }

    await Promise.all(
      chunks.map((chunk, index) => SecureStore.setItemAsync(`${key}.${index}`, chunk))
    );
    await SecureStore.setItemAsync(`${key}.__chunks`, String(chunks.length));
  },

  async removeItem(key: string): Promise<void> {
    try {
      const meta = await SecureStore.getItemAsync(`${key}.__chunks`);
      if (meta !== null) {
        const count = Number(meta);
        if (Number.isInteger(count) && count > 0) {
          await Promise.all(
            Array.from({ length: count }, (_, i) =>
              SecureStore.deleteItemAsync(`${key}.${i}`)
            )
          );
        }
        await SecureStore.deleteItemAsync(`${key}.__chunks`);
      }
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Ignore cleanup errors on missing keys
    }
  },
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export function isSupabaseConfigured(): boolean {
  return (
    supabaseUrl.startsWith("https://") &&
    supabaseAnonKey.length > 20 &&
    !supabaseAnonKey.startsWith("your-")
  );
}

let cachedClient: SupabaseClient<Database> | null = null;

export function getSupabaseClient(): SupabaseClient<Database> {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY in mobile/.env."
    );
  }

  if (!cachedClient) {
    cachedClient = createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: ChunkedSecureStoreAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: "pkce",
      },
    });
  }

  return cachedClient;
}
