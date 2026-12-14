import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backend = process.env.PROXY_TARGET || "http://127.0.0.1:8080";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000,
    strictPort: true,
    proxy: {
      "/api": {
        target: backend,
        changeOrigin: true,
      },
      "/socket.io": {
        target: backend,
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
