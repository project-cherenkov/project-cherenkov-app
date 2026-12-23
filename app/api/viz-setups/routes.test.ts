import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("#content", () => ({ editorials: [], materials: [], editorialTranslations: [], materialTranslations: [], visualizations: [] }));

const store = vi.hoisted(() => ({
  listSetups: vi.fn(),
  existingRow: vi.fn(), // test helper, not part of the store: the one row already saved
  findShared: vi.fn(),
  insertSetup: vi.fn(),
  updateSetup: vi.fn(),
  deleteSetup: vi.fn(),
  deleteAllSetups: vi.fn(),
  withSetupLock: vi.fn(),
}));
const auth = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/viz-setups-store", () => store);
vi.mock("@/lib/auth-guard", () => auth);

import { DELETE as deleteSetupRoute, PATCH } from "./[id]/route";
import { GET as getShared } from "./shared/[token]/route";
import { DELETE as deleteAll, GET, POST } from "./route";

const ID = "0b7e1c36-3f4d-4a39-9d1b-0e5f6a7b8c9d";
const row = (over = {}) => ({ id: ID, engine: "blackbody-spectrum-comparison", name: "A", config: { temperatureK: 5000 }, sizeBytes: 22, shareToken: null, updatedAt: new Date("2026-12-22"), ...over });
const json = (method: string, body: unknown, contentType = "application/json") =>
  new Request("http://x/api/viz-setups", { method, headers: { "content-type": contentType }, body: JSON.stringify(body) });
const params = <T,>(value: T) => ({ params: Promise.resolve(value) });

beforeEach(() => {
  vi.resetAllMocks();
  auth.getCurrentUser.mockResolvedValue({ id: "u1" });
  store.listSetups.mockResolvedValue([]);
  // The stand-in for the locked transaction uses the same mocks. `list` answers with
  // whatever `existingRow` returns as well, so a test can set up one existing row.
  store.withSetupLock.mockImplementation(async (userId: string, work: (setups: unknown) => unknown) =>
    work({
      list: async () => {
        const rows = await store.listSetups(userId);
        const one = await store.existingRow(userId, ID);
        return one && !rows.some((r: { id: string }) => r.id === one.id) ? [...rows, one] : rows;
      },
      insert: (values: unknown) => store.insertSetup(userId, values),
      update: (id: string, values: unknown) => store.updateSetup(userId, id, values),
    }),
  );
});

describe("saved setups API", () => {
  it("answers 401 to everything private when signed out", async () => {
    auth.getCurrentUser.mockResolvedValue(null);
    expect((await GET(new Request("http://x/api/viz-setups"))).status).toBe(401);
    expect((await POST(json("POST", {}))).status).toBe(401);
    expect((await deleteAll()).status).toBe(401);
    expect((await PATCH(json("PATCH", {}), params({ id: ID }))).status).toBe(401);
    expect((await deleteSetupRoute(new Request("http://x"), params({ id: ID }))).status).toBe(401);
    expect(store.insertSetup).not.toHaveBeenCalled();
  });

  it("saves a valid setup and reports the usage", async () => {
    store.insertSetup.mockResolvedValue(row());
    const response = await POST(json("POST", { engine: "blackbody-spectrum-comparison", name: " A ", config: { temperatureK: 5000 } }));
    expect(response.status).toBe(201);
    expect(store.insertSetup).toHaveBeenCalledWith("u1", { engine: "blackbody-spectrum-comparison", name: "A", config: { temperatureK: 5000 }, sizeBytes: 21 });
    expect((await response.json()).usage).toMatchObject({ count: 1, maxCount: 20, maxBytes: 65536 });
  });

  it("refuses bad engines, names and configurations before touching the database", async () => {
    const cases: [unknown, number][] = [
      [{ engine: "graph-array-stepper", name: "A", config: {} }, 400],
      [{ engine: "blackbody-spectrum-comparison", name: "", config: { temperatureK: 5000 } }, 400],
      [{ engine: "blackbody-spectrum-comparison", name: "A", config: { temperatureK: -1 } }, 400],
      [{ engine: "blackbody-spectrum-comparison", name: "A", config: { temperatureK: 5000, pad: "x".repeat(9000) } }, 413],
    ];
    for (const [body, status] of cases) expect((await POST(json("POST", body))).status).toBe(status);
    expect((await POST(json("POST", {}, "text/plain"))).status).toBe(400);
    expect(store.insertSetup).not.toHaveBeenCalled();
  });

  it("refuses a 21st setup and an overflowing total with 409", async () => {
    store.listSetups.mockResolvedValue(Array.from({ length: 20 }, (_, i) => row({ id: String(i) })));
    const body = { engine: "blackbody-spectrum-comparison", name: "A", config: { temperatureK: 5000 } };
    const full = await POST(json("POST", body));
    expect(full.status).toBe(409);
    expect((await full.json()).error).toBe("setup_limit");
    store.listSetups.mockResolvedValue([row({ sizeBytes: 65530 })]);
    expect((await (await POST(json("POST", body))).json()).error).toBe("storage_limit");
    expect(store.insertSetup).not.toHaveBeenCalled();
  });

  it("answers 404 for a setup that is not the caller's, exactly as for one that does not exist", async () => {
    store.existingRow.mockResolvedValue(undefined);
    const other = await PATCH(json("PATCH", { name: "Hi" }), params({ id: ID }));
    expect(other.status).toBe(404);
    expect(store.existingRow).toHaveBeenCalledWith("u1", ID);
    store.deleteSetup.mockResolvedValue(false);
    expect((await deleteSetupRoute(new Request("http://x"), params({ id: ID }))).status).toBe(404);
    expect((await PATCH(json("PATCH", {}), params({ id: "not-a-uuid" }))).status).toBe(404);
    expect(store.updateSetup).not.toHaveBeenCalled();
  });

  it("starts sharing with a fresh token, keeps an existing one, and stops it by clearing", async () => {
    store.existingRow.mockResolvedValue(row());
    store.updateSetup.mockImplementation(async (_u: string, _i: string, values: { shareToken?: string | null }) => row({ shareToken: values.shareToken ?? null }));
    await PATCH(json("PATCH", { shared: true }), params({ id: ID }));
    const token = store.updateSetup.mock.calls[0]![2].shareToken as string;
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    store.existingRow.mockResolvedValue(row({ shareToken: token }));
    await PATCH(json("PATCH", { shared: true }), params({ id: ID }));
    expect(store.updateSetup.mock.calls[1]![2].shareToken).toBe(token);
    await PATCH(json("PATCH", { shared: false }), params({ id: ID }));
    expect(store.updateSetup.mock.calls[2]![2].shareToken).toBeNull();
  });

  it("checks a replacement configuration against the engine the setup was saved for", async () => {
    store.existingRow.mockResolvedValue(row());
    const response = await PATCH(json("PATCH", { config: { temperatureK: -3 } }), params({ id: ID }));
    expect(response.status).toBe(400);
    expect(store.updateSetup).not.toHaveBeenCalled();
  });
});

describe("shared setup read", () => {
  it("returns the engine, name and configuration, and nothing about the owner", async () => {
    store.findShared.mockResolvedValue({ engine: "orbital-sandbox", name: "N", config: { eccentricity: 0.3 } });
    const response = await getShared(new Request("http://x"), params({ token: "A".repeat(22) }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ engine: "orbital-sandbox", name: "N", config: { eccentricity: 0.3 } });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("answers 404 to an unknown, switched-off or malformed token without querying for the last", async () => {
    store.findShared.mockResolvedValue(undefined);
    expect((await getShared(new Request("http://x"), params({ token: "A".repeat(22) }))).status).toBe(404);
    store.findShared.mockClear();
    expect((await getShared(new Request("http://x"), params({ token: "x'; --" }))).status).toBe(404);
    expect(store.findShared).not.toHaveBeenCalled();
  });
});
