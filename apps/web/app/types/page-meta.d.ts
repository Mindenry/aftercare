declare module '#app' {
  interface PageMeta {
    requiresAuth?: boolean
    guestOnly?: boolean
    surface?: 'public' | 'auth' | 'portal' | 'console' | 'tech'
  }
}

export {}
