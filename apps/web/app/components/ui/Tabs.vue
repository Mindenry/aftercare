<script setup lang="ts">
interface TabItem {
  key: string
  label: string
  count?: number
}

const props = defineProps<{
  tabs: TabItem[]
  ariaLabel?: string
}>()

const active = defineModel<string>({ required: true })
</script>

<template>
  <div class="border-b border-line" role="tablist" :aria-label="ariaLabel ?? 'Sections'">
    <div class="flex flex-wrap gap-x-1 gap-y-1 sm:flex-nowrap sm:gap-x-0 sm:gap-y-0">
      <button
        v-for="tab in props.tabs"
        :key="tab.key"
        type="button"
        role="tab"
        :aria-selected="active === tab.key"
        :tabindex="active === tab.key ? 0 : -1"
        class="group relative -mb-px flex h-10 shrink-0 items-center gap-2 rounded-[var(--ac-radius-sm)] px-3 text-[13.5px] transition-colors duration-[var(--ac-duration-fast)] sm:rounded-none"
        :class="
          active === tab.key
            ? 'bg-selected font-medium text-ink sm:bg-transparent'
            : 'text-muted hover:bg-hover hover:text-ink sm:hover:bg-transparent'
        "
        @click="active = tab.key"
      >
        {{ tab.label }}
        <span
          v-if="tab.count !== undefined"
          class="ac-mono text-[12.5px] tabular-nums"
          :class="active === tab.key ? 'text-ink-2' : 'text-muted'"
        >
          {{ tab.count }}
        </span>
        <span
          v-if="active === tab.key"
          class="absolute inset-x-0 bottom-0 hidden h-[2px] rounded-full bg-accent sm:block"
          aria-hidden="true"
        />
      </button>
    </div>
  </div>
</template>
