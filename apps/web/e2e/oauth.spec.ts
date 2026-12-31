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
      has: page.getByRole("button", { name: `Connect ${name}`, exact: true }),
    });
    await expect(form.locator('[name="service"]')).toHaveValue(service);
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
