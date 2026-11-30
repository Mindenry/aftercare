<script setup lang="ts">
import { consoleNav } from '~/utils/navigation'
</script>

<template>
  <UiAppShell surface="console" :nav="consoleNav" section="Operations console">
    <slot />
  </UiAppShell>
</template>
