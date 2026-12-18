import { describe, expect, it } from "vitest";
import { buildAuthorizeUrl, exchangeCode, refreshTokens } from "@/lib/hevy/oauth";
import { HevyApiError, HevyAuthError } from "@/lib/hevy/errors";

type Captured = { url: string; init?: RequestInit };

function mockFetch(status: number, json: unknown, captured: Captured[]): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    captured.push({ url: String(input), init });
    return new Response(JSON.stringify(json), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
}

describe("buildAuthorizeUrl", () => {
  it("has exactly the client_id, redirect_uri and state parameters", () => {
    const url = new URL(
      buildAuthorizeUrl({
        clientId: "client",
        redirectUri: "http://localhost:3000/api/auth/callback",
        state: "abc",
      }),
    );
    expect(url.origin + url.pathname).toBe("https://hevy.com/oauth/authorize");
    expect([...url.searchParams.keys()].sort()).toEqual(["client_id", "redirect_uri", "state"]);
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/auth/callback");
    expect(url.searchParams.get("state")).toBe("abc");
  });
});

describe("exchangeCode", () => {
  it("posts exactly the four form fields and maps the response", async () => {
    const captured: Captured[] = [];
    const result = await exchangeCode({
      code: "the-code",
      clientId: "client",
      clientSecret: "secret",
      fetchImpl: mockFetch(
        200,
        { access_token: "a", refresh_token: "r", expires_in: 3600, user_id: "u1", username: "simon" },
        captured,
      ),
    });
    expect(captured[0].url).toBe("https://hevy.com/api/token");
    const body = new URLSearchParams(String(captured[0].init?.body));
    expect([...body.keys()].sort()).toEqual(["client_id", "client_secret", "code", "grant_type"]);
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("the-code");
    expect(result).toEqual({
      accessToken: "a",
      refreshToken: "r",
      expiresIn: 3600,
      userId: "u1",
      username: "simon",
    });
  });

  it("throws HevyAuthError on a non-2xx answer", async () => {
    await expect(
      exchangeCode({
        code: "bad",
        clientId: "client",
        clientSecret: "secret",
        fetchImpl: mockFetch(400, { error: "invalid_grant" }, []),
      }),
    ).rejects.toBeInstanceOf(HevyAuthError);
  });
});

describe("refreshTokens", () => {
  it("posts exactly the four form fields and maps the response", async () => {
    const captured: Captured[] = [];
    const result = await refreshTokens({
      refreshToken: "old-refresh",
      clientId: "client",
      clientSecret: "secret",
      fetchImpl: mockFetch(200, { access_token: "new-a", refresh_token: "new-r", expires_in: 3600 }, captured),
    });
    const body = new URLSearchParams(String(captured[0].init?.body));
    expect([...body.keys()].sort()).toEqual(["client_id", "client_secret", "grant_type", "refresh_token"]);
    expect(body.get("grant_type")).toBe("refresh_token");
    expect(body.get("refresh_token")).toBe("old-refresh");
    expect(result).toEqual({ accessToken: "new-a", refreshToken: "new-r", expiresIn: 3600 });
  });

  it("throws HevyAuthError on a non-2xx answer", async () => {
    await expect(
      refreshTokens({
        refreshToken: "old",
        clientId: "client",
        clientSecret: "secret",
        fetchImpl: mockFetch(401, {}, []),
      }),
    ).rejects.toBeInstanceOf(HevyAuthError);
  });
});

describe("token endpoint errors", () => {
  const args = { refreshToken: "r", clientId: "id", clientSecret: "secret" };

  it.each([400, 401])("treats %i as an invalid grant (reconnect needed)", async (status) => {
    await expect(refreshTokens({ ...args, fetchImpl: mockFetch(status, { error: "invalid_grant" }, []) })).rejects.toBeInstanceOf(HevyAuthError);
  });

  it.each([429, 500, 503])("treats %i as temporary, not as a disconnect", async (status) => {
    const result = refreshTokens({ ...args, fetchImpl: mockFetch(status, {}, []) });
    await expect(result).rejects.toBeInstanceOf(HevyApiError);
    await expect(refreshTokens({ ...args, fetchImpl: mockFetch(status, {}, []) })).rejects.not.toBeInstanceOf(HevyAuthError);
  });

  it("sends a timeout signal with the request", async () => {
    const captured: Captured[] = [];
    await refreshTokens({ ...args, fetchImpl: mockFetch(200, { access_token: "a", refresh_token: "b", expires_in: 3600 }, captured) });
    expect(captured[0].init?.signal).toBeInstanceOf(AbortSignal);
  });
});
