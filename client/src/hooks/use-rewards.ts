import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { getAdminHeaders } from "@/lib/admin";

export type RewardsSummary = {
  points: number;
  bonusBalance: number;
  pointsPerUsd: number;
  inventory: Array<{ itemId: string; count: number }>;
};

async function fetchRewardsSummary(): Promise<RewardsSummary> {
  const res = await fetch(api.rewards.summary.path, {
    headers: getAdminHeaders(),
  });
  if (!res.ok) {
    throw new Error("Не удалось загрузить баланс наград");
  }
  return res.json();
}

export function useRewardsSummary() {
  return useQuery({
    queryKey: [api.rewards.summary.path],
    queryFn: fetchRewardsSummary,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });
}

export function useExchangePoints() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (points: number) => {
      const res = await fetch(api.rewards.exchange.path, {
        method: api.rewards.exchange.method,
        headers: {
          "Content-Type": "application/json",
          ...getAdminHeaders(),
        },
        body: JSON.stringify({ points }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.message || "Не удалось выполнить обмен");
      }
      return payload as {
        success: boolean;
        exchangedUsd: number;
        pointsUsed: number;
        points: number;
        bonusBalance: number;
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.rewards.summary.path] });
    },
  });
}
