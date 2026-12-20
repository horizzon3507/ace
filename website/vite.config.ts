import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

function readBotVersion(): string {
  try {
    const pkg = JSON.parse(
      readFileSync(path.resolve(__dirname, "../package.json"), "utf8"),
    ) as { version?: string };
    return pkg.version ?? "1.0.0-alpha";
  } catch {
    return "1.0.0-alpha";
  }
}

function readCommit(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short=7", "HEAD"], {
      cwd: path.resolve(__dirname, ".."),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

export default defineConfig({
  plugins: [react()],
  base: "./",
  define: {
    __ACE_VERSION__: JSON.stringify(readBotVersion()),
    __ACE_COMMIT__: JSON.stringify(readCommit()),
  },
  server: {
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${process.env.ACE_DASHBOARD_PORT || "3480"}`,
        changeOrigin: false,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) {
            return "react-vendor";
          }
          return undefined;
        },
      },
    },
  },
});
