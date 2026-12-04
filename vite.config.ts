import { defineConfig } from "vitest/config";
import { createLibraryProxyPlugin } from "./server/data4libraryProxy.ts";

export default defineConfig(({ mode }) => ({
  plugins: [createLibraryProxyPlugin(mode)],
  server: {
    port: 5173,
  },
  build: {
    chunkSizeWarningLimit: 1200,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
}));
