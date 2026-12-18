const SNIPPET_MAX = 300;

/** Hevy rejected the token or the authorization code. */
export class HevyAuthError extends Error {
  constructor(message = "Hevy rejected the authorization") {
    super(message);
    this.name = "HevyAuthError";
  }
}

/** The user's Hevy connection is gone and must be made again. */
export class HevyDisconnectedError extends Error {
  constructor(message = "Hevy connection ended") {
    super(message);
    this.name = "HevyDisconnectedError";
  }
}

/** Hevy answered 429. Do not retry automatically. */
export class HevyRateLimitError extends Error {
  constructor(message = "Hevy rate limit reached") {
    super(message);
    this.name = "HevyRateLimitError";
  }
}

/** Any other non-2xx answer from the Hevy API. */
export class HevyApiError extends Error {
  readonly status: number;
  readonly bodySnippet: string;

  constructor(status: number, bodySnippet: string) {
    super(`Hevy API error ${status}`);
    this.name = "HevyApiError";
    this.status = status;
    this.bodySnippet = bodySnippet.slice(0, SNIPPET_MAX);
  }
}
