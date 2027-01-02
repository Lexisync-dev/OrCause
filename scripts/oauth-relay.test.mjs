import { expect, test } from "bun:test";
import { callbackHost, relay } from "./oauth-relay.mjs";

const state = "a".repeat(43);
const send = (
  query,
  path = "/oauth/callback/notion",
  host = callbackHost,
  method = "GET",
) =>
  relay(
    new Request("https://" + host + path + "?" + query, {
      method,
      headers: { host },
    }),
  );
test("only the allowlisted callback parameters reach the local browser", () => {
  const r = send(
    "code=fixture&state=" + state + "&next=https://example.org&scope=unknown",
  );
  expect(r.status).toBe(303);
  expect(r.headers.get("location")).toBe(
    "http://127.0.0.1:3000/oauth/callback/notion?state=" +
      state +
      "&code=fixture",
  );
  expect(r.headers.get("cache-control")).toContain("no-store");
  expect(
    send("error=denied&state=" + state, "/oauth/callback/slack").headers.get(
      "location",
    ),
  ).toEndWith("&error=access_denied");
});
test("deny other routes, invalid hosts, methods and ambiguous callbacks", () => {
  for (const path of [
    "/",
    "/credentials",
    "/oauth/start/notion",
    "/oauth/callback/github",
    "/oauth/callback/notion/",
    "/playground/credentials",
  ])
    expect(send("", path).status).toBe(404);
  expect(send("", undefined, "other.example").status).toBe(404);
  expect(send("", undefined, callbackHost, "POST").status).toBe(404);
  for (const q of [
    "code=abc",
    "state=" + state,
    "code=x&code=y&state=" + state,
    "code=x&error=y&state=" + state,
    "code=x&state=" + state + "&state=" + state,
  ])
    expect(send(q).status).toBe(400);
});
test("Microsoft callback forwards only the authorization response", () => {
  const response = send(
    `code=fixture&state=${state}&session_state=omit`,
    "/oauth/callback/microsoft",
  );
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe(
    `http://127.0.0.1:3000/oauth/callback/microsoft?state=${state}&code=fixture`,
  );
});
