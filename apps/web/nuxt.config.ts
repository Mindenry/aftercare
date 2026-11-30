import tailwindcss from '@tailwindcss/vite'

const apiInternal = process.env.NUXT_API_INTERNAL || 'http://localhost:3001'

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
    head: {
      htmlAttrs: { lang: 'en', 'data-theme': 'light' },
      title: 'AFTERCARE — Warranty and field service, on the record',
      titleTemplate: '%s · AFTERCARE',
      meta: [
        {
          name: 'description',
          content:
            'AFTERCARE keeps warranty, service cases, dispatch and repair records in one accountable system.',
        },
        { name: 'theme-color', content: '#131516' },
        { name: 'color-scheme', content: 'light dark' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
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
    },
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
