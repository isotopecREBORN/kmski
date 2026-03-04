import { useMutation } from "@tanstack/react-query";
import { api } from "@shared/routes";

// Using a custom fetch directly to match the expected API contract
export function useVerifyUid() {
  return useMutation({
    mutationFn: async (uid: string) => {
      // Assuming api.verify.check.path is /api/verify
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid }),
      });
      
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || "UID не найден или зарегистрирован не по нашей ссылке.");
      }
      
      return await res.json();
    }
  });
}
