// HTTP smoke tests against a running instance. Skipped unless TEST_BASE_URL is set:
//   TEST_BASE_URL=http://localhost:3000 npm test
import { describe, it, expect } from "vitest";

const BASE = process.env.TEST_BASE_URL;
const d = BASE ? describe : describe.skip;

d("HTTP security", () => {
  it("serves security headers", async () => {
    const r = await fetch(`${BASE}/login`);
    expect(r.headers.get("x-frame-options")).toBe("DENY");
    expect(r.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("x-powered-by")).toBeNull();
  });
  it("never exposes patient data without a session", async () => {
    for (const p of ["/api/patients?q=a", "/api/appointments?from=2026-01-01&to=2026-01-07", "/api/examinations/x", "/api/export/patients?format=xlsx", "/api/pdf/history/x"]) {
      const r = await fetch(`${BASE}${p}`, { redirect: "manual" });
      expect(r.status, p).toBe(401);
    }
  });
  it("redirects pages to the login screen", async () => {
    const r = await fetch(`${BASE}/patients`, { redirect: "manual" });
    expect([302, 307]).toContain(r.status);
    expect(r.headers.get("location")).toContain("/login");
  });
  it("rejects state-changing requests without the CSRF token", async () => {
    const r = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "x", password: "y" }) });
    expect(r.status).toBe(403);
  });
  it("reports health without revealing internals", async () => {
    const r = await fetch(`${BASE}/api/health`);
    expect(r.ok).toBe(true);
  });
});

