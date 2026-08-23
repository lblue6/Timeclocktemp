import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // Exposes server on local network (e.g. for iPad / tablets on same Wi-Fi)
    port: 3000,
    allowedHosts: true, // Allows tunnel domains (localtunnel, ngrok, etc.) without host header blocking
    proxy: {
      "/api": {
        target: "http://127.0.0.1:5001",
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
