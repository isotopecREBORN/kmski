declare module "localtunnel" {
  import type { EventEmitter } from "node:events";

  export interface Tunnel extends EventEmitter {
    url: string;
    close(): void;
  }

  export interface LocalTunnelOptions {
    port: number;
    host?: string;
    subdomain?: string;
    local_host?: string;
  }

  function localtunnel(options: LocalTunnelOptions): Promise<Tunnel>;
  export default localtunnel;
}
