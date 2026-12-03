<script setup lang="ts">
const colorMode = useColorMode()
</script>

<template>
  <ClientOnly>
    <select
      v-model="colorMode.preference"
      aria-label="화면 테마"
      class="color-mode-select"
    >
      <option value="system">
        기기 설정
      </option>
      <option value="light">
        라이트
      </option>
      <option value="dark">
        다크
      </option>
    </select>
    <template #fallback>
      <span
        class="color-mode-placeholder"
        aria-hidden="true"
      />
    </template>
  </ClientOnly>
</template>
