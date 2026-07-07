import { useEffect, useRef, useState } from "react";
import { api } from "@shared/routes";

export type MineSignal = {
  id: string;
  text: string;
  publishedAt: string;
  author?: string;
};

type MineSignalsResponse = {
  items: MineSignal[];
};

type ConnectionState = "connecting" | "live" | "reconnecting";
const STREAM_RECONNECT_DELAY_MS = 1_000;
const FALLBACK_SYNC_INTERVAL_MS = 1_000;
const STREAM_STALE_AFTER_MS = 20_000;

function buildPayloadSignature(payload: MineSignalsResponse): string {
  return payload.items
    .map((item) => `${item.id}|${item.publishedAt}|${item.author ?? ""}|${item.text}`)
    .join("::");
}

async function fetchMineSignals(): Promise<MineSignalsResponse> {
  const res = await fetch(api.mineSignals.list.path, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Не удалось загрузить сигналы Гермеса");
  }
  return res.json();
}

export function useMineSignals() {
  const [data, setData] = useState<MineSignalsResponse>();
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");

  const mountedRef = useRef(true);
  const dataRef = useRef<MineSignalsResponse>();
  const streamRef = useRef<EventSource | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pollingTimerRef = useRef<number | null>(null);
  const lastMessageAtRef = useRef(0);
  const appliedEpochRef = useRef(0);
  const latestSignatureRef = useRef("");
  const requestIdRef = useRef(0);

  const applyPayload = (next: MineSignalsResponse) => {
    lastMessageAtRef.current = Date.now();
    const signature = buildPayloadSignature(next);
    if (signature === latestSignatureRef.current && dataRef.current) {
      setIsError(false);
      setIsLoading(false);
      return;
    }

    latestSignatureRef.current = signature;
    appliedEpochRef.current += 1;
    setData(next);
    dataRef.current = next;
    setIsError(false);
    setIsLoading(false);
  };

  const load = async (showLoader = false) => {
    const requestId = ++requestIdRef.current;
    const startedAtEpoch = appliedEpochRef.current;

    if (showLoader) {
      setIsFetching(true);
    }

    try {
      const next = await fetchMineSignals();
      if (!mountedRef.current) return;
      if (requestId !== requestIdRef.current) return;
      if (startedAtEpoch !== appliedEpochRef.current) return;
      applyPayload(next);
    } catch {
      if (!mountedRef.current) return;
      setIsError(!dataRef.current);
    } finally {
      if (!mountedRef.current) return;
      setIsLoading(false);
      if (showLoader) {
        setIsFetching(false);
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    void load();

    const clearReconnectTimer = () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };

    const closeStream = () => {
      if (streamRef.current) {
        streamRef.current.close();
        streamRef.current = null;
      }
    };

    const scheduleReconnect = () => {
      if (!mountedRef.current || reconnectTimerRef.current !== null) return;
      setConnectionState("reconnecting");
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        connectStream();
      }, STREAM_RECONNECT_DELAY_MS);
    };

    const connectStream = () => {
      if (!mountedRef.current) return;

      clearReconnectTimer();
      closeStream();
      setConnectionState(dataRef.current ? "reconnecting" : "connecting");

      const source = new EventSource(`${api.mineSignals.stream.path}?transport=sse&t=${Date.now()}`);
      streamRef.current = source;

      source.onopen = () => {
        if (!mountedRef.current) return;
        lastMessageAtRef.current = Date.now();
        setConnectionState("live");
        setIsError(false);
      };

      source.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as MineSignalsResponse;
          if (!mountedRef.current) return;

          applyPayload(payload);
          setConnectionState("live");
        } catch {
          if (!mountedRef.current) return;
          setIsError(!dataRef.current);
          scheduleReconnect();
        }
      };

      source.onerror = () => {
        if (!mountedRef.current) return;
        closeStream();
        setIsError(!dataRef.current);
        void load();
        scheduleReconnect();
      };
    };

    const syncFallback = () => {
      void load();
      if (Date.now() - lastMessageAtRef.current > STREAM_STALE_AFTER_MS) {
        scheduleReconnect();
      }
    };

    connectStream();

    pollingTimerRef.current = window.setInterval(() => {
      if (!document.hidden) {
        syncFallback();
      }
    }, FALLBACK_SYNC_INTERVAL_MS);

    const onVisible = () => {
      if (!document.hidden) {
        syncFallback();
      }
    };

    document.addEventListener("visibilitychange", onVisible);

    return () => {
      mountedRef.current = false;
      document.removeEventListener("visibilitychange", onVisible);
      clearReconnectTimer();
      if (pollingTimerRef.current !== null) {
        window.clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
      }
      closeStream();
    };
  }, []);

  return {
    data,
    isLoading,
    isError,
    isFetching,
    connectionState,
    refetch: async () => {
      await load(true);
      return { data: dataRef.current };
    },
  };
}
