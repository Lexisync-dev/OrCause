import { expect, test } from "@playwright/test";

test("OAuth binds consent to this browser and clears denied callbacks", async ({
  page,
  context,
  baseURL,
}) => {
  const endpoint = "/oauth/start/github";
  const options = { form: {}, maxRedirects: 0 };
  const denied = await page.request.post(endpoint, {
    ...options,
    headers: { origin: "https://wrong.example" },
  });
  expect(denied.headers().location).toBe("/credentials?oauth=failed");
  await page.goto("/credentials");
  const form = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Connect GitHub" }) });
  await expect(form).toHaveAttribute("action", endpoint);
  const response = await page.request.post(endpoint, {
    ...options,
    headers: { origin: String(baseURL) },
  });
  expect(response.status()).toBe(303);
  const location = new URL(response.headers().location);
  expect(location.origin + location.pathname).toBe(
    "https://github.com/login/oauth/authorize",
  );
  const params = location.searchParams;
  expect(params.get("code_challenge_method")).toBe("S256");
  expect(params.has("client_secret")).toBe(false);
  expect(params.get("redirect_uri")).toBe(`${baseURL}/oauth/callback/github`);
  const binding = async () =>
    (await context.cookies()).find((c) => c.name === "orcause-oauth-github");
  expect((await binding())?.httpOnly).toBe(true);
  const url = new URL(String(params.get("redirect_uri")));
  url.searchParams.set("state", String(params.get("state")));
  url.searchParams.set("error", "access_denied");
  await page.goto(url.href);
  await expect(page).toHaveURL("/credentials?oauth=failed");
  await expect(page.getByText(/Could not connect the account/)).toBeVisible();
  expect(await binding()).toBeUndefined();
});
