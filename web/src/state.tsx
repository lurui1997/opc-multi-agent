import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { PublicState } from "../../shared/types.ts";
import { api } from "./api";
import { browserSession } from "./static-api.ts";

const staticSite = import.meta.env.VITE_OPC_STATIC === "1";

interface StoreValue {
  data: PublicState | null;
  error: string | null;
  flash: string | null;
  clearFlash: () => void;
  setData: (data: PublicState) => void;
  run: <T>(work: () => Promise<T>) => Promise<T | undefined>;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PublicState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api.state());
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "控制面没有连上");
    }
  }, []);

  useEffect(() => {
    if (staticSite) {
      const session = browserSession();
      setData(session.snapshot());
      setError(null);
      return session.subscribe(() => setData(session.snapshot()));
    }
    let alive = true;
    const pull = () => {
      if (!alive) return;
      void load();
    };
    pull();
    const source = new EventSource("/api/stream");
    let timer = 0;
    source.onmessage = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(pull, 40);
    };
    const retry = window.setInterval(() => {
      if (alive) {
        setData((current) => {
          if (!current) pull();
          return current;
        });
      }
    }, 1500);
    return () => {
      alive = false;
      source.close();
      window.clearTimeout(timer);
      window.clearInterval(retry);
    };
  }, [load]);

  const run = useCallback(async <T,>(work: () => Promise<T>) => {
    try {
      setFlash(null);
      return await work();
    } catch (reason) {
      setFlash(reason instanceof Error ? reason.message : "没有完成");
      return undefined;
    }
  }, []);

  const value = useMemo<StoreValue>(
    () => ({ data, error, flash, clearFlash: () => setFlash(null), setData, run }),
    [data, error, flash, run],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("Store 缺失");
  return value;
}
