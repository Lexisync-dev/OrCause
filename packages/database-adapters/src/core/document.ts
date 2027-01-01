// Stop consuming a cursor as soon as the workflow payload budget is exceeded.
export async function collectDocuments(
  source: AsyncIterable<unknown>,
  limit: number,
  encode: (row: unknown) => unknown,
) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 500)
    throw Error("Invalid document limit.");
  const documents = [];
  let bytes = 2;
  for await (const document of source) {
    const json = JSON.stringify(encode(document));
    bytes += Buffer.byteLength(json) + 1;
    if (documents.length >= limit || bytes > 60000 || json.includes("\\u0000"))
      throw Error("Invalid document result.");
    documents.push(JSON.parse(json));
  }
  return { documents, documentCount: documents.length };
}
