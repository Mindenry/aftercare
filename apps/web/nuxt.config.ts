import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

const apiInternal = process.env.NUXT_API_INTERNAL || 'http://localhost:3001'
const serviceWorkerDir = fileURLToPath(new URL('./service-worker/public', import.meta.url))

export default defineNuxtConfig({
  compatibilityDate: '2026-11-30',
  devtools: { enabled: false },

  modules: ['@pinia/nuxt'],

  css: ['~/assets/css/main.css'],

  vite: {
    plugins: [tailwindcss()],
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },

  app: {
    // Content rises into place on navigation instead of cutting.
    pageTransition: { name: 'page', mode: 'out-in' },
    layoutTransition: { name: 'page', mode: 'out-in' },
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'AFTERCARE — Warranty and field service, on the record',
      titleTemplate: '%s · AFTERCARE',
      meta: [
        {
          name: 'description',
          content:
            'AFTERCARE keeps warranty, service cases, dispatch and repair records in one accountable system.',
        },
        { name: 'theme-color', content: '#f1f3f2' },
        { name: 'color-scheme', content: 'light dark' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'apple-mobile-web-app-title', content: 'AFTERCARE' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icons/icon-192.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/icons/apple-touch-icon.png' },
        { rel: 'manifest', href: '/manifest.webmanifest' },
      ],
      script: [
        {
          key: 'aftercare-theme',
          innerHTML:
            "(function(){try{var s=localStorage.getItem('aftercare-theme');var d=window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=(s==='light'||s==='dark')?s:(d?'dark':'light')}catch(e){document.documentElement.dataset.theme='light'}})()",
        },
      ],
    },
  },

  runtimeConfig: {
    // Server-only: where the proxy sends /api requests. Override with NUXT_API_INTERNAL.
    apiInternal,
    public: {
      apiBase: '/api/v1',
      appName: 'AFTERCARE',
      features: {
        // Flip to true when the portal read/write endpoints are deployed
        // (NUXT_PUBLIC_FEATURES_PORTAL_API=true).
        portalApi: true,
        // Flip when /reports/* is deployed (NUXT_PUBLIC_FEATURES_REPORTS_API=true).
        reportsApi: true,
      },
    },
  },

  // The hand-written worker and offline page live outside public/ so the source stays in one
  // owned folder. Both are served at the site root, which is required for scope "/".
  nitro: {
    publicAssets: [{ dir: serviceWorkerDir, baseURL: '/', maxAge: 0 }],
  },

  // Signed-in surfaces render in the browser: the session lives in an httpOnly cookie and the
  // shell is user-specific, so server HTML would necessarily disagree with the first client render.
  routeRules: {
    '/app': { ssr: false },
    '/app/**': { ssr: false },
    '/portal': { ssr: false },
    '/portal/**': { ssr: false },
    '/tech': { ssr: false },
    '/tech/**': { ssr: false },
    '/login': { ssr: false },
    '/register': { ssr: false },
    '/forgot-password': { ssr: false },
    '/fonts/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
  },
})
