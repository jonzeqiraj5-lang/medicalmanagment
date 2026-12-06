"use client";

export class ApiError extends Error {
  constructor(public status: number, public code: string, public fields?: Record<string, string[]>) {
    super(code);
  }
}

function csrfToken(): string {
  const m = document.cookie.match(/(?:^|;\s*)kj_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

/** JSON API client: same-origin, CSRF header on every request, typed errors. */
export async function api<T = unknown>(url: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const headers: Record<string, string> = { "x-csrf-token": csrfToken() };
  let payload: BodyInit | undefined;
  if (opts.form) payload = opts.form;
  else if (opts.body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(opts.body);
  }
  const res = await fetch(url, { method: opts.method ?? (payload ? "POST" : "GET"), headers, body: payload, credentials: "same-origin" });
  if (res.status === 401 && !url.startsWith("/api/auth")) {
    window.location.href = "/login?expired=1";
    throw new ApiError(401, "unauthorized");
  }
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? "server_error", data?.fields);
  return data as T;
}

export function errorKey(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "forbidden") return "common.forbiddenAction";
    if (e.code === "duplicate") return "common.duplicate";
    if (e.code === "validation") return "common.validation";
    if (e.code.includes(".")) return e.code; // already an i18n key from the server
  }
  return "common.error";
}
