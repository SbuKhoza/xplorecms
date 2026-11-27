import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { resolveEnvironment } from './src/config/env.js'

// Every dev/build run must name an environment through Vite's mode: `--mode staging` or `--mode production` (the npm scripts do). The
// mode and VITE_APP_ENV must agree, the configuration is validated here, and a production BUILD additionally needs CMS_CONFIRM_PRODUCTION
// to be set to "xploresoweto" so it cannot happen by accident. Invalid configuration stops the build before anything is produced.
export default defineConfig(({ mode, command }) => {
  if (mode === 'test') return { plugins: [react(), tailwindcss()], test: { environment: 'jsdom', setupFiles: ['./test/setup.js'], globals: true, include: ['test/**/*.test.{js,jsx}'], env: { VITE_APP_ENV: 'staging' } } }
  if (mode !== 'staging' && mode !== 'production') throw new Error(`Unsupported mode "${mode}". Use "npm run dev", "npm run build:staging" or "npm run build:production".`)
  const fileEnv = loadEnv(mode, process.cwd(), 'VITE_')
  const env = resolveEnvironment({ ...fileEnv, ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('VITE_'))) })
  if (env.name !== mode) throw new Error(`Mode "${mode}" does not match VITE_APP_ENV "${env.name}".`)
  if (command === 'build' && env.isProduction && process.env.CMS_CONFIRM_PRODUCTION !== env.projectId) {
    throw new Error(`A production build needs CMS_CONFIRM_PRODUCTION=${env.projectId}. Use "npm run build:production" after reading docs/ENVIRONMENTS.md.`)
  }
  // Ship ONLY the selected environment's identifiers: swap the full registry for a single-environment one in the browser bundle.
  const registry = fileURLToPath(new URL(`./src/config/registry.${env.name}.js`, import.meta.url))
  return { plugins: [react(), tailwindcss()], resolve: { alias: [{ find: './registry.js', replacement: registry }] } }
})
