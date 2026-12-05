import type { MeDTO } from "@life/core/finance";
import { cookies } from "next/headers";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

/** Reads the signed-in user on the server (forwards the session cookie). Null when signed out. */
export async function getMe(): Promise<MeDTO | null> {
  const jar = await cookies();
  const cookie = jar.toString();
  if (!cookie) return null;
  try {
    const res = await fetch(`${API_URL}/api/me`, { headers: { cookie }, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as MeDTO;
  } catch {
    return null;
  }
}
