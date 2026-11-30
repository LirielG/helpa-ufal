import type { ValidationError } from "../validators";

/** `status` of an ApiError raised when the request never got a response. */
export const NETWORK_ERROR_STATUS = 0;

/** An `errors[]` item as received. The body is not validated, so `code` may be missing. */
export type ApiValidationError = ValidationError & { code?: string };

export type ApiErrorOptions = {
  code?: string;
  details?: Record<string, unknown>;
  retryAfterSeconds?: number;
};

export class ApiError extends Error {
  readonly status: number;
  readonly errors: ApiValidationError[];
  /** Stable identifier from the error body; what the screen picks its text by. */
  readonly code?: string;
  readonly details?: Record<string, unknown>;
  /** From the `Retry-After` header of a 429: how long until the quota resets. */
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    message: string,
    errors: ApiValidationError[] = [],
    { code, details, retryAfterSeconds }: ApiErrorOptions = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.code = code;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const CONNECTION_ERROR_MESSAGE =
  "Não foi possível conectar ao servidor. Tente novamente.";

export function isConnectionFailure(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === NETWORK_ERROR_STATUS ||
      (error.status >= 500 && error.status < 600))
  );
}

export const ACTIVITY_REMOVED_MESSAGE =
  "Esta ação foi removida pela moderação.";

/**
 * The API's answer for an activity moderation removed: the detail gives it to
 * anyone but the author and managers, and every write gives it to everyone.
 */
export function isActivityRemoved(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 410 &&
    error.code === "ACTIVITY_REMOVED"
  );
}
