import { expect, test } from "bun:test";
import { driveRequest, googleDelivery } from "../src";

test("Drive search escapes literals and writes only to fixed endpoints", async () => {
  const search = driveRequest({ operation: "search", name: "a'b" });
  expect(new URL(search.url).searchParams.get("q")).toContain("a\\'b");
  expect(() =>
    driveRequest({ operation: "download", fileId: "../secret", name: "" }),
  ).toThrow();
  const rename = driveRequest({
    operation: "rename",
    fileId: "demo",
    name: "report",
  });
  expect(rename.method).toBe("PATCH");
  expect(rename.body).toEqual({ name: "report" });
  const deliver = (transport) =>
    googleDelivery(
      driveRequest,
      (fn) => fn("synthetic-token", "account"),
      undefined,
      transport,
    );
  const download = await deliver(async (url, init) => {
    expect(url).toBe(
      "https://www.googleapis.com/drive/v3/files/demo?alt=media",
    );
    expect(init.redirect).toBe("error");
    return new Response(new Uint8Array([0, 255]));
  }).request({ operation: "download", fileId: "demo", name: "" });
  expect(download.body.base64).toBe("AP8=");
  const upload = await deliver(async (url, init) => {
    expect(new URL(url).searchParams.get("uploadType")).toBe("multipart");
    expect(init.headers["Content-Type"]).toStartWith("multipart/related");
    expect(
      Buffer.from(await init.body.arrayBuffer()).includes(
        Buffer.from([0, 255]),
      ),
    ).toBe(true);
    return Response.json({
      id: "demo",
      name: "test.bin",
      modifiedTime: new Date().toISOString(),
      mimeType: "application/octet-stream",
      extra: true,
    });
  }).request({ operation: "upload", value: download.body, name: "test.bin" });
  expect(upload.body.extra).toBeUndefined();
});
