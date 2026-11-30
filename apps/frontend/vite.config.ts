import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
declare const process: { env: Record<string, string | undefined> }
const extraHosts = (process.env.SDL_ALLOWED_HOSTS ?? '')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean)
// Di belakang reverse proxy TLS, klien HMR harus menyambung ke port publik proxy
// (mis. 443), bukan ke 5173. Kosong = perilaku default Vite (akses langsung).
const hmrClientPort = Number(process.env.SDL_HMR_CLIENT_PORT ?? '') || undefined
// Backend yang melayani /api. R6A (2026-11-30): backend Go dipensiunkan, jadi default-nya
// Express. Di produksi Caddy meneruskan /api/* langsung ke Express (jalur ini hanya dipakai
// akses lokal :5174 tanpa Caddy). SDL_API_UPSTREAM diisi hanya untuk menguji upstream lain.
const apiUpstream = (process.env.SDL_API_UPSTREAM ?? '').trim() || 'http://api-express:8080'
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: '0.0.0.0', port: 5173, strictPort: true,
    allowedHosts: ['localhost', '127.0.0.1', ...extraHosts],
    hmr: hmrClientPort ? { clientPort: hmrClientPort } : true,
    proxy: { '/api': { target: apiUpstream, changeOrigin: true } }
  }
})
