export type Transport = (url: string, init: RequestInit) => Promise<Response>;

// Keep request URLs (including Telegram bot tokens), response text and transport
// exceptions out of workflow errors. Bound streamed bodies before JSON parsing.
export async function requestJson(
  send: Transport,
  url: string,
  init: RequestInit,
  secret: string,
): Promise<unknown> {
  try {
    init.signal?.throwIfAborted();
    const response = await send(url, {
      ...init,
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw Error();
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > 512000) throw Error();
        chunks.push(value);
      }
    } finally {
      await reader.cancel();
    }
    const result = JSON.parse(
      new TextDecoder("utf8", { fatal: true }).decode(Buffer.concat(chunks)),
    );
    if (JSON.stringify(result).includes(secret)) throw Error();
    return result;
  } catch {
    throw Error("Provider request failed.");
  }
}
