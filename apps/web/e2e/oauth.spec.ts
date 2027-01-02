import { expect, test } from "@playwright/test";

for (const provider of ["google", "github"])
  test(`${provider} OAuth binds consent to this browser and clears denied callbacks`, async ({
    page,
    context,
    baseURL,
  }) => {
    const endpoint = `/oauth/start/${provider}`;
    const options = { form: {}, maxRedirects: 0 };
    const denied = await page.request.post(endpoint, {
      ...options,
      headers: { origin: "https://wrong.example" },
    });
    expect(denied.headers().location).toBe("/credentials?oauth=failed");
    await page.goto("/credentials");
    const form = page.locator("form").filter({
      has: page.getByRole("button", {
        name: provider === "google" ? "Connect Google" : "Connect GitHub",
        exact: true,
      }),
    });
    await expect(form).toHaveAttribute("action", endpoint);
    const response = await page.request.post(endpoint, {
      ...options,
      headers: { origin: String(baseURL) },
    });
    expect(response.status()).toBe(303);
    const location = new URL(response.headers().location);
    expect(location.origin + location.pathname).toBe(
      provider === "google"
        ? "https://accounts.google.com/o/oauth2/v2/auth"
        : "https://github.com/login/oauth/authorize",
    );
    const params = location.searchParams;
    expect(params.get("code_challenge_method")).toBe("S256");
    if (provider === "google") {
      expect(params.get("access_type")).toBe("offline");
      expect(params.get("scope")).toBe("openid email");
    }
    expect(params.has("client_secret")).toBe(false);
    expect(params.get("redirect_uri")).toBe(
      `${baseURL}/oauth/callback/${provider}`,
    );
    const binding = async () =>
      (await context.cookies()).find(
        (c) => c.name === `orcause-oauth-${provider}`,
      );
    expect((await binding())?.httpOnly).toBe(true);
    const url = new URL(String(params.get("redirect_uri")));
    url.searchParams.set("state", String(params.get("state")));
    url.searchParams.set("error", "access_denied");
    await page.goto(url.href);
    await expect(page).toHaveURL("/credentials?oauth=failed");
    await expect(page.getByText(/Could not connect the account/)).toBeVisible();
    expect(await binding()).toBeUndefined();
  });

for (const [name, service, scope] of [
  ["Google Sheets", "sheets", "spreadsheets"],
  ["Gmail", "gmail", "gmail.send"],
]) {
  test(`${name} asks only for the selected service permission`, async ({
    page,
    baseURL,
  }) => {
    await page.goto("/credentials");
    const form = page.locator("form").filter({
      has: page.getByRole("button", { name: "Connect Google", exact: true }),
    });
    const choice = form.getByRole("checkbox", { name, exact: true });
    await expect(choice).not.toBeChecked();
    await choice.check();
    await expect(form.locator("input:checked")).toHaveValue(service);
    const res = await page.request.post("/oauth/start/google", {
      headers: { origin: String(baseURL) },
      form: { service },
      maxRedirects: 0,
    });
    const url = new URL(res.headers().location);
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("scope")).toBe(
      `openid email https://www.googleapis.com/auth/${scope}`,
    );
  });
}

test("combined Google consent keeps both selections through denial and rejects duplicates", async ({
  page,
  context,
  baseURL,
}) => {
  const submit = (body: string) =>
    page.request.post("/oauth/start/google", {
      data: body,
      headers: {
        origin: String(baseURL),
        "content-type": "application/x-www-form-urlencoded",
      },
      maxRedirects: 0,
    });
  for (const invalid of [
    "service=gmail&service=gmail",
    "service=gmail&service=unsupportedService",
  ])
    expect((await submit(invalid)).headers().location).toBe(
      "/credentials?oauth=failed",
    );
  await page.goto("/credentials");
  const form = page.locator('form[action="/oauth/start/google"]');
  await expect(form).toHaveCount(1);
  for (const name of ["Gmail", "Google Sheets"])
    await form.getByRole("checkbox", { name, exact: true }).check();
  const body = await form.evaluate((element) => {
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(element as HTMLFormElement))
      params.append(key, String(value));
    return params.toString();
  });
  const res = await submit(body);
  const target = new URL(res.headers().location);
  expect(target.origin).toBe("https://accounts.google.com");
  expect(target.searchParams.get("scope")).toBe(
    "openid email https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/gmail.send",
  );
  const cookie = async () =>
    (await context.cookies()).find((c) => c.name === "orcause-oauth-google");
  expect((await cookie())?.value.split(".").slice(1)).toEqual([
    "gmail",
    "sheets",
  ]);
  const callback = new URL(String(target.searchParams.get("redirect_uri")));
  callback.searchParams.set("state", String(target.searchParams.get("state")));
  callback.searchParams.set("error", "access_denied");
  await page.goto(callback.href);
  await expect(page).toHaveURL("/credentials?oauth=failed");
  expect(await cookie()).toBeUndefined();
});

test("provider permissions and actions fit narrow credential pages", async ({
  page,
}) => {
  await page.goto("/credentials");
  const action = page.getByRole("button", {
    name: "Connect Google",
    exact: true,
  });
  await expect(action).toBeEnabled();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 920 });
    await expect(action).toBeInViewport();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
  }
});

test("Notion page selection uses a browser bound redirect without exposing the target", async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto("/credentials");
  const form = page.locator('form[action="/oauth/start/notion"]');
  await expect(
    form.getByRole("button", { name: "Connect Notion" }),
  ).toBeEnabled();
  const res = await page.request.post("/oauth/start/notion", {
    form: {},
    headers: { origin: String(baseURL) },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(303);
  const url = new URL(res.headers().location);
  expect(url.origin + url.pathname).toBe(
    "https://api.notion.com/v1/oauth/authorize",
  );
  expect(url.searchParams.get("owner")).toBe("user");
  expect(url.searchParams.has("scope")).toBe(false);
  expect(url.searchParams.get("redirect_uri")).toBe(
    baseURL + "/oauth/callback/notion",
  );
  const binding = async () =>
    (await context.cookies()).find((c) => c.name === "orcause-oauth-notion");
  expect((await binding())?.httpOnly).toBe(true);
  await page.goto(
    "/oauth/callback/notion?error=access_denied&state=" +
      url.searchParams.get("state"),
  );
  await expect(page).toHaveURL("/credentials?oauth=failed");
  expect(await binding()).toBeUndefined();
});
