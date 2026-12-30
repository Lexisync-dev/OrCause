import type { Json } from "./contracts";

// Bound by the host to a single approved operation. No arbitrary URLs, headers or secrets.
export interface HttpClient {
  request(body?: Json): Promise<{ status: number } & Record<string, Json>>;
}
