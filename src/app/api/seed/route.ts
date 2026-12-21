import { NextResponse } from "next/server";
// Disabled on Cloudflare: hero/item data is static JSON refreshed daily by
// the GitHub Action in .github/workflows/daily-sync.yml (no database).
export async function POST() {
  return NextResponse.json({ success: false, error: "Seed disabled: data updates via daily GitHub Action" }, { status: 410 });
}
