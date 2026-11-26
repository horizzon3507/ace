import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

function readBotVersion(): string {
  try {
    const pkg = JSON.parse(
      readFileSync(path.resolve(__dirname, "../package.json"), "utf8"),
    ) as { version?: string };
    return pkg.version ?? "1.0.0-canary.0";
  } catch {
    return "1.0.0-canary.0";
  }
}

function readMainCommit(): string {
  try {
    return execSync("git rev-parse --short main", {
      cwd: path.resolve(__dirname, ".."),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "8d72656";
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  define: {
    __ACE_VERSION__: JSON.stringify(readBotVersion()),
    __ACE_MAIN_COMMIT__: JSON.stringify(readMainCommit()),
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
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (
            /\/node_modules\/(react|react-dom|scheduler)\//.test(id)
          ) {
            return "react-vendor";
          }
          if (
            /\/node_modules\/(@base-ui|@carbon|lucide-react|@fortawesome)\//.test(
              id,
            )
          ) {
            return "ui-vendor";
          }
          if (id.includes("/node_modules/@tanstack/")) {
            return "table-vendor";
          }
          return undefined;
        },
      },
    },
  },
});
