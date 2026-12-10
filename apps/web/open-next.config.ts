import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incremental cache needed: every page is dynamic (per-user data).
export default defineCloudflareConfig();
