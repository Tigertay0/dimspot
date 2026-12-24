/** What the API answered when it was not a success, or status 0 when nothing answered. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Thin fetch wrapper that surfaces the API's error message to the caller. */
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  }).catch((error: unknown) => {
    if (init?.signal?.aborted) throw error;
    // The browser's own wording ("Failed to fetch") reaches the screen otherwise.
    throw new ApiError("No connection. Check your internet, then try again.", 0);
  });

  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      (body as { error?: string }).error ?? `Request failed (${response.status})`,
      response.status,
    );
  }
  return body as T;
}

/**
 * Whether a failed read is worth one more try. A dropped connection or a
 * server fault may pass; a 4xx is the server's answer, and asking again only
 * delays the message (or, for a 429, digs the hole deeper).
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status > 0 && error.status < 500) return false;
  return failureCount < 1;
}
