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
        new URL("./shims/path-posix.js", import.meta.url),
      ),
      "node:crypto": fileURLToPath(
        new URL("./shims/crypto.js", import.meta.url),
      ),
    },
  },
});
