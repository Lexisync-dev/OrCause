export function publicWebhookBase(base: string) {
  if (!base.startsWith("https://")) return false;
  const { hostname } = new URL(base);
  return !["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}
