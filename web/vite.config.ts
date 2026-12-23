import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 8888,
    proxy: {
      "/api": process.env.VITE_ANALYTICS_PROXY ?? "http://localhost:8000",
    },
  },
});
