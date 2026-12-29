import { defineConfig } from "vite";

export default defineConfig({
  server: { proxy: { "/api": `http://localhost:${process.env.LOBBY_PORT ?? 8081}` } },
  // Phaser is most of this, and every player needs all of it.
  build: { chunkSizeWarningLimit: 2000 },
});
