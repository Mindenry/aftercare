<script setup lang="ts">
useHead({
  htmlAttrs: { lang: 'en' },
})

onMounted(() => {
  useTheme().restore()
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <UiToastHost />
</template>
