import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "./route";

// Same no-mocking approach as the sibling scene-builder route tests: with
// DATABASE_URL unset, getCurrentUser() fails closed to "no session", so this
// exercises the real code path.
function makeRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/scene-builder/visualizations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const validBody = {
  slug: "two-circles",
  title: "Two circles",
  engine: "composed-scene",
  config: { canvas: { widthPx: 320, heightPx: 200 }, elements: [] },
};

describe("POST /api/scene-builder/visualizations — requires authentication", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
  });

  it("returns 401 for an unauthenticated request, before touching the filesystem", async () => {
    const response = await POST(makeRequest(validBody));
    expect(response.status).toBe(401);
  });

  it("never returns 200 for an unauthenticated request", async () => {
    const response = await POST(makeRequest(validBody));
    expect(response.status).not.toBe(200);
  });

  it("returns 401 even for a malformed body — auth is checked first", async () => {
    const response = await POST(makeRequest({ nonsense: true }));
    expect(response.status).toBe(401);
  });
});
