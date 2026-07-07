import localtunnel from "localtunnel";

export function isDevHttpsTunnelEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  const flag = (process.env.DEV_HTTPS_TUNNEL ?? "1").trim().toLowerCase();
  return flag !== "0" && flag !== "false" && flag !== "off" && flag !== "no";
}

export type DevTunnel = {
  /** Public HTTPS URL (for Telegram Mini App / BotFather). */
  url: string;
  close: () => void;
};

function toHttps(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return trimmed;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^http:\/\//i.test(trimmed)) {
    return "https://" + trimmed.slice("http://".length);
  }
  return `https://${trimmed}`;
}

/**
 * Exposes local HTTP server as HTTPS (localtunnel → *.loca.lt).
 * Telegram WebApp requires HTTPS; localhost is not accepted in the bot menu.
 */
export async function startLocalHttpsTunnel(port: number): Promise<DevTunnel> {
  const subdomain = process.env.DEV_TUNNEL_SUBDOMAIN?.trim();
  const tunnel = await localtunnel({
    port,
    ...(subdomain ? { subdomain } : {}),
  });

  const url = toHttps(tunnel.url);

  return {
    url,
    close: () => {
      tunnel.close();
    },
  };
}
