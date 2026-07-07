import { useQuery } from "@tanstack/react-query";
import { getAdminHeaders } from "@/lib/admin";

type AdminMeResponse = {
  isAdmin?: boolean;
  requesterId?: string;
};

async function fetchAdminStatus(): Promise<AdminMeResponse> {
  const res = await fetch("/api/admin/me", { headers: getAdminHeaders() });
  if (!res.ok) {
    return { isAdmin: false, requesterId: "" };
  }
  const payload = (await res.json().catch(() => ({}))) as AdminMeResponse;
  return {
    isAdmin: Boolean(payload.isAdmin),
    requesterId: typeof payload.requesterId === "string" ? payload.requesterId : "",
  };
}

export function useAdminStatus() {
  const query = useQuery({
    queryKey: ["/api/admin/me"],
    queryFn: fetchAdminStatus,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  return {
    isAdmin: Boolean(query.data?.isAdmin),
    requesterId: query.data?.requesterId ?? "",
    isLoading: query.isLoading,
  };
}

