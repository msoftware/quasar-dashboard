<template>
  <!-- the only v-html of the library: markdown-it output, always sanitized by DOMPurify (FR-MD-2) -->
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div class="qd-markdown" data-testid="qd-markdown" v-html="html" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { renderMarkdown } from '../../utils/markdown'

const props = defineProps<{ source: string }>()
const html = computed(() => renderMarkdown(props.source))
</script>

<style lang="scss">
.qd-markdown {
  overflow-wrap: anywhere;
  > :first-child {
    margin-top: 0;
  }
  h1,
  h2,
  h3,
  h4 {
    margin: 0.4em 0 0.3em;
    line-height: 1.25;
    font-weight: 500;
  }
  h1 {
    font-size: 1.6rem;
  }
  h2 {
    font-size: 1.35rem;
  }
  h3 {
    font-size: 1.15rem;
  }
  p,
  ul,
  ol {
    margin: 0 0 0.6em;
  }
  a {
    color: var(--q-primary);
  }
  code {
    padding: 0 3px;
    border-radius: 3px;
    background: rgba(127, 127, 127, 0.15);
  }
}
.body--dark .qd-markdown a {
  color: color-mix(in srgb, var(--q-primary) 55%, #fff);
}
</style>
