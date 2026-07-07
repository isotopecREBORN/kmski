import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { getAdminHeaders } from "@/lib/admin";

export type TaskItem = {
  id: string;
  title: string;
  description: string;
  rewardPoints: number;
  period: "daily" | "weekly" | "one_time";
  category: "daily" | "weekly" | "milestone";
  status: "available" | "claimed" | "locked";
  nextAvailableAt?: string;
  lastClaimedAt?: string;
  blockedReason?: string;
};

async function fetchTasks(): Promise<{ items: TaskItem[] }> {
  const res = await fetch(api.tasks.list.path, {
    headers: getAdminHeaders(),
  });
  if (!res.ok) {
    throw new Error("Не удалось загрузить задания");
  }
  return res.json();
}

export function useTasks() {
  return useQuery({
    queryKey: [api.tasks.list.path],
    queryFn: fetchTasks,
    staleTime: 10_000,
    refetchOnWindowFocus: false,
  });
}

export function useClaimTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (taskId: string) => {
      const url = api.tasks.claim.path.replace(":id", taskId);
      const res = await fetch(url, {
        method: api.tasks.claim.method,
        headers: {
          "Content-Type": "application/json",
          ...getAdminHeaders(),
        },
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.message || "Не удалось получить награду");
      }
      return payload as {
        success: boolean;
        taskId: string;
        awardedPoints: number;
        points: number;
        bonusBalance: number;
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.tasks.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.rewards.summary.path] });
    },
  });
}
