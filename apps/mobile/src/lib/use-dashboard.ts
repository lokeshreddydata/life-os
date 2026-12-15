import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { getDashboardData, saveDailySummary, type DashboardData } from "@lifeos/database";
import { supabase } from "./supabase";

/** Loads the shared dashboard model (same logic as web) and reloads on focus. */
export function useDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const d = await getDashboardData(supabase);
      setData(d);
      setError(null);
      if (d) saveDailySummary(supabase, d).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  return { data, error, loading, reload };
}
