import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";

/** Loads data on focus and exposes run() for mutations that reload afterwards. */
export function useLoader<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      setData(await load());
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not load.", ok: false });
    }
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  async function run(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await fn();
      setMsg({ text: success, ok: true });
      await reload();
      return true;
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not save.", ok: false });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { data, msg, setMsg, busy, run, reload };
}
