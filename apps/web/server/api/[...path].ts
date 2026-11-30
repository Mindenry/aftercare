import { getRequestURL, proxyRequest } from 'h3'

/**
 * Same-origin proxy for the API. Keeping the browser on /api avoids CORS in development and
 * lets the server target change at runtime via NUXT_API_INTERNAL without rebuilding the client.
 */
export default defineEventHandler((event) => {
  const config = useRuntimeConfig()
  const url = getRequestURL(event)
  const base = String(config.apiInternal).replace(/\/+$/, '')
  const target = `${base}/api${url.pathname.slice('/api'.length)}${url.search}`

  return proxyRequest(event, target)
})
