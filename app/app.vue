<script setup lang="ts">
useHead({
  htmlAttrs: { lang: 'ko' },
  link: [{ rel: 'icon', href: '/favicon.ico' }]
})

useSeoMeta({
  title: '논밭지도',
  description: '인구감소지역의 농지 정보를 한곳에서 확인하세요.'
})
</script>

<!-- template와 scss는 무조건 분리 -->
<template>
  <div>
    <header class="site-header">
      <div class="site-container site-header__content">
        <NuxtLink
          class="site-header__name"
          to="/"
        >
          논밭지도
        </NuxtLink>
        <ColorModeSelect />
      </div>
    </header>

    <main class="site-container">
      <NuxtPage />
    </main>
  </div>
</template>
