export default defineNuxtPlugin(() => {
  const auth = useAuthStore()
  // Do not block first paint; middleware awaits the same promise for protected routes.
  void auth.ensureSession()
})
