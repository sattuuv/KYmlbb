import { NextResponse } from "next/server";
// Disabled on Cloudflare: daily scrape runs in GitHub Actions
// (.github/workflows/daily-sync.yml) and commits refreshed JSON.
export async function GET() {
  return NextResponse.json({ success: false, error: "Cron scrape moved to GitHub Actions daily-sync" }, { status: 410 });
}
