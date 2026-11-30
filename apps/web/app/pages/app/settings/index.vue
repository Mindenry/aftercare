<script setup lang="ts">
definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
await navigateTo('/app/settings/users', { replace: true })
</script>

<template>
  <div />
</template>
