import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { Plugin } from "vite";

/**
 * Build-time image optimiser.
 *
 * Every PNG/JPG imported by the app (static imports, `figma:asset/…`, and
 * import.meta.glob with or without `?url`) is emitted as a resized WebP in the
 * production build. Source files and import paths stay untouched, and `vite dev`
 * still serves the originals.
 *
 * - Longest edge capped at MAX_EDGE (sharp never enlarges).
 * - Tiny UI graphics (< SKIP_BYTES) are left as-is.
 * - Results are cached in node_modules/.cache so rebuilds are fast.
 */
const MAX_EDGE = 2048;
const QUALITY = 80;
const SKIP_BYTES = 40 * 1024;
const CACHE_DIR = path.resolve("node_modules/.cache/image-optimizer");

export function imageOptimizer(): Plugin {
  let isBuild = false;
  let sharp: typeof import("sharp") | null = null;
  let saved = 0;
  let count = 0;

  return {
    name: "image-optimizer",
    enforce: "pre",
    configResolved(config) {
      isBuild = config.command === "build";
    },
    async buildStart() {
      if (!isBuild) return;
      sharp = (await import("sharp")).default as any;
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    },
    async load(id) {
      if (!isBuild || !sharp) return null;
      const [file, query = ""] = id.split("?");
      if (!/\.(png|jpe?g)$/i.test(file)) return null;
      if (query && query !== "url") return null; // leave ?raw, ?inline etc. alone
      if (!file.includes(`${path.sep}src${path.sep}`) && !file.includes("/src/")) return null;
      if (!fs.existsSync(file)) return null;

      const input = fs.readFileSync(file);
      if (input.length < SKIP_BYTES) return null;

      const hash = crypto.createHash("sha1").update(input).update(`${MAX_EDGE}-${QUALITY}`).digest("hex").slice(0, 16);
      const cached = path.join(CACHE_DIR, `${hash}.webp`);
      let output: Buffer;
      if (fs.existsSync(cached)) {
        output = fs.readFileSync(cached);
      } else {
        output = await sharp!(input)
          .rotate() // respect EXIF orientation from phone photos
          .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
          .webp({ quality: QUALITY, effort: 4 })
          .toBuffer();
        fs.writeFileSync(cached, output);
      }
      if (output.length >= input.length) return null; // never make a file bigger

      saved += input.length - output.length;
      count++;
      const name = path.basename(file).replace(/\.(png|jpe?g)$/i, ".webp");
      const ref = this.emitFile({ type: "asset", name, source: output });
      return `export default import.meta.ROLLUP_FILE_URL_${ref};`;
    },
    buildEnd() {
      if (isBuild && count) {
        this.info?.(`image-optimizer: ${count} images → WebP, saved ${(saved / 1048576).toFixed(1)} MB`);
        console.log(`\n[image-optimizer] ${count} images converted to WebP, saved ${(saved / 1048576).toFixed(1)} MB`);
      }
    },
  };
}
