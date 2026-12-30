export type Transport = (
  url: string,
  options: RequestInit,
) => Promise<Response>;
export function providerSignal(signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(10000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}
export async function providerJson(
  response: Response,
  token: string,
): Promise<unknown> {
  if (!response.body) throw Error("Missing response.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "",
    size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1048576) throw new Error();
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
  const result = JSON.parse(text + decoder.decode());
  if (JSON.stringify(result).includes(token))
    throw Error("Unsafe provider response.");
  return result;
}
export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("Invalid provider data.");
  return value as Record<string, unknown>;
}
