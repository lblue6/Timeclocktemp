import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0", // Binds explicitly to all IPv4 interfaces for tablet access
    port: 3000,
    strictPort: true,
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
