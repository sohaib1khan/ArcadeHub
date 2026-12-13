import * as esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

await esbuild.build({
  entryPoints: [path.join(root, "src/index.ts")],
  bundle: true,
  format: "iife",
  globalName: "ArcadeSDK",
  outfile: path.join(root, "dist/arcade-sdk.js"),
  target: ["es2020"],
  minify: false,
});

console.log("bundled dist/arcade-sdk.js");
