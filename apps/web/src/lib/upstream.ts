/**
 * Where the web app finds the API, and the headers every call to it carries.
 * Locally the API runs beside Next. In production it runs in a private
 * Hugging Face Space, reached with a read token (SPACE_TOKEN) that never
 * leaves the server.
 */
export const API_URL = (process.env.API_URL ?? "http://localhost:4000").replace(/\/$/, "");

export function upstreamHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);
  const token = process.env.SPACE_TOKEN;
  if (token) headers.set("authorization", `Bearer ${token}`);
  return headers;
}
