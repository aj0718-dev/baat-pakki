// Thin wrappers around the backend JSON API. Keys never reach the browser.
import { useEffect, useState } from "react";

export type Status = {
  stt: "sarvam" | "gemini" | "browser";
  tts: "sarvam" | "browser";
  ai: "anthropic" | "gemini" | "sarvam" | "sample";
  aiModel: string | null;
  publicBaseUrl: string | null;
};

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function parse<T>(res: Response): Promise<T> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON */
  }
  if (!res.ok) {
    const b = (body ?? {}) as { error?: string; message?: string };
    throw new ApiError(b.error ?? "http_error", b.message ?? `Server error (${res.status}). Please try again.`, res.status);
  }
  return body as T;
}

export async function getJSON<T>(url: string): Promise<T> {
  try {
    return await parse<T>(await fetch(url));
  } catch (e) {
    throw toApiError(e);
  }
}

export async function postJSON<T>(url: string, data: unknown): Promise<T> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return await parse<T>(res);
  } catch (e) {
    throw toApiError(e);
  }
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  return new ApiError("network", "Can't reach the Baat Pakki server. Check your connection and try again.", 0);
}

let statusPromise: Promise<Status> | null = null;
export function fetchStatus(): Promise<Status> {
  statusPromise ??= getJSON<Status>("/api/status").catch((e) => {
    statusPromise = null;
    throw e;
  });
  return statusPromise;
}

export function useStatus(): Status | null {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    let alive = true;
    fetchStatus()
      .then((s) => alive && setStatus(s))
      .catch(() => alive && setStatus(null));
    return () => {
      alive = false;
    };
  }, []);
  return status;
}
