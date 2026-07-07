import { useMutation } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { getAdminHeaders, getCurrentUserId } from "@/lib/admin";

type VerifyResponse = {
  success: boolean;
  message: string;
  code?: string;
  uid?: string;
  telegramId?: string;
};

type VerifyInput = {
  uid: string;
  telegramId?: string;
  username?: string;
  firstName?: string;
};

export function useVerifyUid() {
  return useMutation({
    mutationFn: async (input: VerifyInput): Promise<VerifyResponse> => {
      const requesterId = getCurrentUserId();
      const verifyUrl = requesterId
        ? `${api.verify.check.path}?userId=${encodeURIComponent(requesterId)}`
        : api.verify.check.path;

      const res = await fetch(verifyUrl, {
        method: api.verify.check.method,
        headers: {
          "Content-Type": "application/json",
          ...getAdminHeaders(),
        },
        body: JSON.stringify(input),
      });

      const payload = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(payload.message || "Ошибка запроса верификации");
      }

      return {
        success: Boolean(payload.success),
        message: typeof payload.message === "string" ? payload.message : "Не удалось определить статус верификации",
        code: typeof payload.code === "string" ? payload.code : undefined,
        uid: typeof payload.uid === "string" ? payload.uid : undefined,
        telegramId: typeof payload.telegramId === "string" ? payload.telegramId : undefined,
      };
    },
  });
}
