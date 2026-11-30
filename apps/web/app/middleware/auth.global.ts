export default defineNuxtRouteMiddleware(async (to) => {
  // The session cookie is httpOnly; the server cannot read it through the proxy without
  // forwarding the incoming request, so auth checks run in the browser.
  if (import.meta.server) return

  const auth = useAuthStore()

  if (to.meta.requiresAuth) {
    await auth.ensureSession()
    if (!auth.user) {
      return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
    }
    return
  }

  if (to.meta.guestOnly) {
    await auth.ensureSession()
    if (auth.user) return navigateTo(auth.defaultRoute)
  }
})
