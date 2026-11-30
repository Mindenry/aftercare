<script setup lang="ts">
import { portalNav } from '~/utils/navigation'
</script>

<template>
  <UiAppShell surface="portal" :nav="portalNav" section="Customer portal">
    <slot />
  </UiAppShell>
</template>
