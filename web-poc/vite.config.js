import { defineConfig } from "vite";
import { viteCommonjs } from "@originjs/vite-plugin-commonjs";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [viteCommonjs()],
  resolve: {
    alias: {
      "node:fs/promises": fileURLToPath(
        new URL("./shims/fs-promises.js", import.meta.url),
      ),
      "node:path/posix": fileURLToPath(
        new URL("./node_modules/path-browserify/index.js", import.meta.url),
      ),
      path: fileURLToPath(
        new URL("./node_modules/path-browserify/index.js", import.meta.url),
      ),
      "node:crypto": fileURLToPath(
        new URL("./shims/crypto.js", import.meta.url),
      ),
    },
  },
  build: {
    commonjsOptions: {
      include: [/node_modules/, /src/, /vendor/],
    },
  },
});
