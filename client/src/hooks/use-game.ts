import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { getAdminHeaders } from "@/lib/admin";

export type GamePlayInput = {
  stake: number;
  choice: "high" | "low";
};

export function usePlayDiceGame() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: GamePlayInput) => {
      const res = await fetch(api.game.play.path, {
        method: api.game.play.method,
        headers: {
          "Content-Type": "application/json",
          ...getAdminHeaders(),
        },
        body: JSON.stringify(input),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.message || "Не удалось выполнить бросок");
      }
      return payload as {
        success: boolean;
        roll: number;
        win: boolean;
        delta: number;
        stake: number;
        choice: "high" | "low";
        points: number;
        bonusBalance: number;
        cooldownMs: number;
        nextAllowedAt?: string;
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.rewards.summary.path] });
    },
  });
}
