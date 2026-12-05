import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Everything is served under one URL prefix (must match the backend's BASE_PATH): the app at /genai-dev/itask/,
// the API at /genai-dev/itask/api/..., Swagger at /genai-dev/itask/docs. Must match BASE_PATH in backend/app/core/config.py.
const base = "/genai-dev/itask/";
const backend = process.env.VITE_PROXY_TARGET ?? "http://localhost:8000";

// In development, API and docs requests are proxied to the FastAPI backend (which uses the same prefix).
// `npm run build` writes the app into backend/static, which the FastAPI backend serves (backend/app/frontend.py).
export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "../backend/static",
    emptyOutDir: true, // remove the previous build's files (outside the frontend folder, so Vite needs this)
  },
  server: {
    port: 5173,
    proxy: {
      [`${base}api`]: { target: backend, changeOrigin: true },
      [`${base}docs`]: { target: backend, changeOrigin: true },
      [`${base}openapi.json`]: { target: backend, changeOrigin: true },
    },
  },
});
