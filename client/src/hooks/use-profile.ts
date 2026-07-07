import { useQuery } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { getAdminHeaders } from "@/lib/admin";

export type ProfileSummary = {
  telegramId: string;
  uid: string;
  username: string;
  firstName: string;
  balance: string;
  points: number;
  rank: number | null;
  accessStatus: string;
  verificationStatus: "verified" | "unverified";
  stats: {
    totalTrades: number;
    openTrades: number;
    successfulTrades: number;
    failedTrades: number;
    earnedUsd: number;
    lostUsd: number;
    netProfitUsd: number;
    successRate: number;
  };
};

async function fetchProfile(): Promise<ProfileSummary> {
  const res = await fetch(api.profile.me.path, { headers: getAdminHeaders() });
  if (!res.ok) {
    throw new Error("Не удалось загрузить профиль");
  }
  return res.json();
}

export function useProfileSummary() {
  return useQuery({
    queryKey: [api.profile.me.path],
    queryFn: fetchProfile,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}
