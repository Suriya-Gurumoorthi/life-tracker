// Builds the hosted demo: the real screens + an in-browser mock API, as static files.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, "..");
// Resolve tools through the installed packages so this works on any machine.
const req = createRequire(path.join(web, "package.json"));
const { build } = req("esbuild");
const intlEntry = createRequire(req.resolve("next-intl")).resolve("use-intl");
const useIntl = intlEntry.slice(0, intlEntry.lastIndexOf("/node_modules/use-intl") + "/node_modules/use-intl".length);
const shims = path.join(here, "shims");
await build({
  entryPoints: [path.join(here, "main.tsx")],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2020",
  outfile: path.join(here, "dist/app.js"),
  jsx: "automatic",
  tsconfig: path.join(web, "tsconfig.json"),
  define: { "process.env.NODE_ENV": '"production"' },
  alias: {
    "next/link": path.join(shims, "next-link.tsx"),
    "next/navigation": path.join(shims, "next-navigation.ts"),
    "next-intl": useIntl,
    "@/lib/auth-client": path.join(shims, "auth-client.ts"),
  },
  logLevel: "warning",
  logOverride: { "unsupported-directive": "silent" },
  nodePaths: [path.join(web, "node_modules")],
});
console.log("built");
