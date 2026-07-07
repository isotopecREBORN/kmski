import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { buildUserScopedUrl, getAdminHeaders } from "@/lib/admin";

export type SignalRecord = {
  id: string;
  asset: string;
  direction: "CALL" | "PUT";
  market: "OTC" | "Forex" | "Crypto" | "Manual";
  timeframe: string;
  confidence: number;
  source: "relay" | "admin" | "auto";
  sourceLabel: string;
  note: string;
  rawText: string;
  publishedAt: string;
  resultStatus: "pending" | "win" | "loss";
  resolvedAt?: string;
  entryPrice?: number;
  exitPrice?: number;
  userFixStatus?: "open" | "win" | "loss";
  userFixedAt?: string;
};

async function fetchSignals(): Promise<{ items: SignalRecord[] }> {
  const res = await fetch(api.signals.list.path, { headers: getAdminHeaders() });
  if (!res.ok) {
    throw new Error("Не удалось загрузить сигналы");
  }
  return res.json();
}

export function useSignalsFeed() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (typeof window === "undefined") return;

    const source = new EventSource(buildUserScopedUrl(api.signals.stream.path));

    source.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as { items: SignalRecord[] };
        queryClient.setQueryData([api.signals.list.path], payload);
      } catch {
        return;
      }
    };

    return () => {
      source.close();
    };
  }, [queryClient]);

  return useQuery({
    queryKey: [api.signals.list.path],
    queryFn: fetchSignals,
    staleTime: 4_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
