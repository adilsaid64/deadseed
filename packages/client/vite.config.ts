import { defineConfig, type Plugin } from "vite";

/** Anyone can read what a browser downloads, so the build fails if server code gets into it. */
const keepServerCodePrivate: Plugin = {
  name: "keep-server-code-private",
  generateBundle(_options, bundle) {
    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== "chunk") continue;
      const leaked = chunk.moduleIds.find((id) => /\/packages\/(server|lobby|players)\//.test(id));
      if (leaked) this.error(`Browsers must never be sent ${leaked}`);
    }
  },
};

export default defineConfig({
  // The browser tests use their own, so they can run while you are playing.
  cacheDir: process.env.VITE_CACHE_DIR ?? "node_modules/.vite",
  plugins: [keepServerCodePrivate],
  server: { proxy: { "/api": `http://localhost:${process.env.LOBBY_PORT ?? 8081}` } },
  // Phaser is most of this, and every player needs all of it.
  build: { chunkSizeWarningLimit: 2000 },
});
