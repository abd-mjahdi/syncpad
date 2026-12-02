import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000, // Replace with your desired port
    strictPort: true, // Optional: exit if port is already in use
  },
})
