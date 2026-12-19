import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { attachRooms } from './server/rooms.mjs'

// https://vite.dev/config/
export default defineConfig({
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
