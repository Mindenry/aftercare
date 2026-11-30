<script setup lang="ts">
import { techNav } from '~/utils/navigation'
</script>

<template>
  <UiAppShell surface="tech" :nav="techNav" section="Technician workspace">
    <slot />
  </UiAppShell>
</template>
