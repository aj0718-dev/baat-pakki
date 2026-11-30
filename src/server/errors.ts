// Friendly, typed errors that the API turns into JSON: { error: code, message }.

export type ErrorCode =
  | "key_not_set"
  | "bad_request"
  | "not_found"
  | "ai_bad_json"
  | "ai_refused"
  | "upstream_auth"
  | "upstream_error"
  | "internal";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const keyNotSet = (feature: string, vars: string) =>
  new HttpError(503, "key_not_set", `${feature} is not available: key not set. Set ${vars} on the server to turn it on.`);
