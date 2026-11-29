import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

// ຕອນພັດທະນາ (npm run dev) ສົ່ງ /api ໄປຫາ server (npm run server) ທີ່ port 8080
const API_TARGET = process.env.API_TARGET || 'http://localhost:8080'

// ---------- ເລກເວີຊັນ ----------
// version = ຈາກ package.json, build = ເວລາ build (ໃຊ້ກວດວ່າມີເວີຊັນໃໝ່ຂຶ້ນເວັບແລ້ວບໍ່)
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'))
const now = new Date()
const pad = (n) => String(n).padStart(2, '0')
const BUILD_ID = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.${pad(now.getHours())}${pad(now.getMinutes())}`
const BUILD_TIME = now.toISOString()

/** ສ້າງ dist/version.json ໃຫ້ແອັບກວດເວີຊັນລ່າສຸດທີ່ຢູ່ເທິງ server */
function versionFilePlugin() {
  return {
    name: 'tadfane-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: pkg.version, build: BUILD_ID, builtAt: BUILD_TIME }, null, 2),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), versionFilePlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(BUILD_ID),
    __APP_BUILT_AT__: JSON.stringify(BUILD_TIME),
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: false },
    },
  },
  build: {
    chunkSizeWarningLimit: 700,
  },
})
