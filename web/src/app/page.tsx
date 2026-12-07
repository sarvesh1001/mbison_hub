import HubHomeClient from "./HubHomeClient";
import type { HubBootstrap } from "../lib/hubApi";

export const dynamic = "force-dynamic";

async function getBootstrap(): Promise<HubBootstrap | null> {
  const apiBase =
    process.env.HUB_API_INTERNAL_URL || "http://127.0.0.1:8085";
  try {
    const res = await fetch(`${apiBase}/api/v1/public/bootstrap`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      success: boolean;
      data?: HubBootstrap;
    };
    return json.success && json.data ? json.data : null;
  } catch {
    return null;
  }
}

export default async function Page() {
  const initialBootstrap = await getBootstrap();
  return <HubHomeClient initialBootstrap={initialBootstrap} />;
}