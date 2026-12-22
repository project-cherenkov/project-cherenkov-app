import { NextResponse } from "next/server";

import { isShareToken } from "@/lib/viz-setups";
import { findShared } from "@/lib/viz-setups-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// A shared setup, read by its link alone: no sign-in, and nothing about whose
// it is. It returns the engine, the name and the configuration; the playground
// checks the configuration again before using it, as it does for pasted JSON.
// A token that does not exist, and one that was switched off, both answer 404.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isShareToken(token)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  try {
    const row = await findShared(token);
    if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json(
      { engine: row.engine, name: row.name, config: row.config },
      { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
    );
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
