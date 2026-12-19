import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { attachRooms } from './server/rooms.mjs'

// https://vite.dev/config/
export default defineConfig({
  server: { fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/fiat_linea.glb"] } },
  plugins: [react(), {
    name: 'openworld-multiplayer',
    configureServer(server) {
      if (server.httpServer) {
        const rooms = attachRooms(server.httpServer)
        server.httpServer.once('close', () => rooms.close())
      }
    },
    configurePreviewServer(server) {
      const rooms = attachRooms(server.httpServer)
      server.httpServer.once('close', () => rooms.close())
    },
  }],
})
