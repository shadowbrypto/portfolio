import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import adminApi from "./admin/server.mjs"

export default defineConfig({
  // adminApi serves the admin page (/admin) its content and uploads; it is part of the dev server only.
  plugins: [react(), adminApi()],
  server: { port: 3100 },
  preview: { port: 3100 },
  build: { outDir: "build", assetsDir: "static", sourcemap: false },
})
