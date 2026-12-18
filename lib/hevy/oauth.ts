import { HevyApiError, HevyAuthError } from "@/lib/hevy/errors";

const TIMEOUT_MS = 10_000;

const AUTHORIZE_URL = "https://hevy.com/oauth/authorize";
const TOKEN_URL = "https://hevy.com/api/token";

type FetchLike = typeof fetch;

export type TokenSet = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

export type ExchangeResult = TokenSet & {
  userId: string;
  username: string;
};

/** Builds the Hevy authorize URL. No scope and no PKCE: scopes are fixed on the Hevy OAuth app. */
export function buildAuthorizeUrl({
  clientId,
  redirectUri,
  state,
}: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

async function postToken(body: URLSearchParams, fetchImpl: FetchLike): Promise<Record<string, unknown>> {
  const response = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Only 400/401 mean the code or refresh token is invalid. Anything else (5xx, 429) is temporary
  // and must not disconnect the user.
  if (response.status === 400 || response.status === 401) {
    throw new HevyAuthError(`Hevy token request failed with status ${response.status}`);
  }
  if (!response.ok) {
    throw new HevyApiError(response.status, await response.text().catch(() => ""));
  }
  const json: unknown = await response.json().catch(() => null);
  if (typeof json !== "object" || json === null) {
    throw new HevyAuthError("Hevy token response was not JSON");
  }
  return json as Record<string, unknown>;
}

function readTokenSet(json: Record<string, unknown>): TokenSet {
  const { access_token, refresh_token, expires_in } = json;
  if (typeof access_token !== "string" || typeof refresh_token !== "string" || typeof expires_in !== "number") {
    throw new HevyAuthError("Hevy token response is missing fields");
  }
  return { accessToken: access_token, refreshToken: refresh_token, expiresIn: expires_in };
}

/** Exchanges an authorization code for tokens. Server-side only. */
export async function exchangeCode({
  code,
  clientId,
  clientSecret,
  fetchImpl = fetch,
}: {
  code: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: FetchLike;
}): Promise<ExchangeResult> {
  const json = await postToken(
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      client_secret: clientSecret,
    }),
    fetchImpl,
  );
  const tokens = readTokenSet(json);
  const { user_id, username } = json;
  if (typeof user_id !== "string" || typeof username !== "string") {
    throw new HevyAuthError("Hevy token response is missing user fields");
  }
  return { ...tokens, userId: user_id, username };
}

/** Refreshes tokens. Refresh tokens are single use: store the returned refresh token before using it. */
export async function refreshTokens({
  refreshToken,
  clientId,
  clientSecret,
  fetchImpl = fetch,
}: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: FetchLike;
}): Promise<TokenSet> {
  const json = await postToken(
    new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    }),
    fetchImpl,
  );
  return readTokenSet(json);
}
