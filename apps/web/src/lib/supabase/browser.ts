"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@lifeos/types";
import { publicEnv } from "@/lib/env";

let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

export function getBrowserClient() {
  if (!client) {
    const { supabaseUrl, supabaseKey } = publicEnv();
    client = createBrowserClient<Database>(supabaseUrl, supabaseKey);
  }
  return client;
}
