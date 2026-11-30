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
    <div class="flex gap-1 overflow-x-auto pb-px sm:overflow-visible">
      <button
        v-for="tab in props.tabs"
        :key="tab.key"
        type="button"
        role="tab"
        :aria-selected="active === tab.key"
        :tabindex="active === tab.key ? 0 : -1"
        class="relative -mb-px flex h-10 shrink-0 items-center gap-1.5 border-b-2 px-3 text-[13px] transition-colors"
        :class="
          active === tab.key
            ? 'border-accent text-ink'
            : 'border-transparent text-muted hover:border-line-control hover:text-ink'
        "
        @click="active = tab.key"
      >
        {{ tab.label }}
        <span
          v-if="tab.count !== undefined"
          class="ac-mono rounded-full bg-sunken px-1.5 text-[11px] text-ink-2"
        >
          {{ tab.count }}
        </span>
      </button>
    </div>
  </div>
</template>
