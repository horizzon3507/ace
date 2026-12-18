import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  plugins: [
    react(),
    viteSingleFile({ removeViteModuleLoader: true, outputFileName: "ace-estudio.html" }),
  ],
  base: "./",
  publicDir: false,
  define: {
    __ACE_VERSION__: JSON.stringify("estudio"),
    __ACE_COMMIT__: JSON.stringify(""),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: path.resolve(__dirname, "../dist-estudio"),
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, "estudio.html"),
    },
  },
});
