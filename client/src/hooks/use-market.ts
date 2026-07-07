import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { getAdminHeaders } from "@/lib/admin";

export type MarketItem = {
  id: string;
  title: string;
  description: string;
  pricePoints: number;
  type: "balance" | "perk" | "cosmetic";
  valueUsd?: number;
  badge?: string;
};

async function fetchMarketItems(): Promise<{ items: MarketItem[] }> {
  const res = await fetch(api.market.items.path, {
    headers: getAdminHeaders(),
  });
  if (!res.ok) {
    throw new Error("Не удалось загрузить маркет");
  }
  return res.json();
}

export function useMarketItems() {
  return useQuery({
    queryKey: [api.market.items.path],
    queryFn: fetchMarketItems,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function useMarketPurchase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (itemId: string) => {
      const res = await fetch(api.market.purchase.path, {
        method: api.market.purchase.method,
        headers: {
          "Content-Type": "application/json",
          ...getAdminHeaders(),
        },
        body: JSON.stringify({ itemId }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.message || "Не удалось выполнить покупку");
      }
      return payload as {
        success: boolean;
        itemId: string;
        points: number;
        bonusBalance: number;
        inventory: Array<{ itemId: string; count: number }>;
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.market.items.path] });
      queryClient.invalidateQueries({ queryKey: [api.rewards.summary.path] });
    },
  });
}
