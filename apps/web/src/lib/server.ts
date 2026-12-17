import type { MeDTO } from "@life/core/finance";
import { cookies } from "next/headers";
import { API_URL, upstreamHeaders } from "./upstream";

/** Reads the signed-in user on the server (forwards the session cookie). Null when signed out. */
export async function getMe(): Promise<MeDTO | null> {
  const jar = await cookies();
  const cookie = jar.toString();
  if (!cookie) return null;
  try {
    const res = await fetch(`${API_URL}/api/me`, { headers: upstreamHeaders({ cookie }), cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as MeDTO;
  } catch {
    return null;
  }
}

/** Which login methods the API has configured. Public, so it works while signed out. Defaults to email-only. */
export async function getAuthConfig(): Promise<{ google: boolean }> {
  try {
    const res = await fetch(`${API_URL}/api/auth-config`, { headers: upstreamHeaders(), cache: "no-store" });
    if (!res.ok) return { google: false };
    const body = (await res.json()) as { google?: boolean };
    return { google: Boolean(body.google) };
  } catch {
    return { google: false };
  }
}
