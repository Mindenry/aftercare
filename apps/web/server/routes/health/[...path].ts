import { getRequestURL, proxyRequest } from 'h3'

/**
 * The API mounts health checks at the origin (outside /api/v1), so mirror that shape here.
 * The proxy keeps the browser same-origin and honours NUXT_API_INTERNAL at runtime.
 */
export default defineEventHandler((event) => {
  const config = useRuntimeConfig()
  const url = getRequestURL(event)
  const base = String(config.apiInternal).replace(/\/+$/, '')

  return proxyRequest(event, `${base}${url.pathname}${url.search}`)
})
