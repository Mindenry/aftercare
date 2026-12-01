<script setup lang="ts">
const { theme } = useTheme()

useHead({
  htmlAttrs: { lang: 'en' },
  meta: [
    {
      key: 'theme-color',
      name: 'theme-color',
      content: computed(() => (theme.value === 'dark' ? '#0b0e0d' : '#f1f3f2')),
    },
  ],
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
