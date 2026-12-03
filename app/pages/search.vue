<script setup lang="ts">
import { won, pricePerSquareMeter, propertyTypes, regionName, koreanDate } from '~~/shared/farmland'

import { regionDesignation } from '~~/shared/region-designations'

const route = useRoute()
const { data, error } = await useFetch('/api/listings', { query: computed(() => route.query) })
const mapOpen = ref(false)
const selectedId = ref('')
const wide = ref(false)
let media: MediaQueryList | undefined
function resize() {
  wide.value = media?.matches ?? false
}
onMounted(() => {
  media = window.matchMedia('(min-width: 1200px)')
  resize()
  media.addListener(resize)
})
onBeforeUnmount(() => media?.removeListener(resize))

const selected = computed(() => data.value?.rows.find(l => l.id === selectedId.value) ?? data.value?.rows[0])
const detailLink = (id: string) => ({ path: '/farmland/' + id, query: route.query })
const page = computed(() => Number(route.query.page || 1))
useSeoMeta({ title: '농지 검색 · 논밭지도' })
if (error.value) setResponseStatus(error.value.statusCode || 500)
</script>

<template>
  <section class="explorer">
    <header class="search-panel">
      <div class="section-title">
        <h1>전국 농지 찾기</h1>
        <span
          v-if="data?.sample"
          class="badge"
        >예시 데이터</span>
      </div>
      <LandSearchForm
        :key="route.fullPath"
        :values="route.query"
      />
    </header>
    <p
      v-if="error"
      role="alert"
      class="notice"
    >
      {{ error.statusCode === 400 ? '검색 조건이 올바르지 않습니다. 지역·지목·예산을 확인해 주세요.' : '농지 정보를 불러오지 못했습니다.' }}
      <NuxtLink to="/search">검색 초기화</NuxtLink>
    </p>
    <div
      v-else-if="data"
      class="results"
      :class="{ 'map-open': mapOpen }"
    >
      <div class="result-list">
        <div class="section-title">
          <h2>농지 {{ data.total }}건</h2>
          <ClientOnly>
            <button
              type="button"
              class="action view-toggle"
              @click="mapOpen = true"
            >
              지도 보기
            </button>
          </ClientOnly>
        </div>
        <small>온비드 농지 공매 · {{ route.query.sort === 'unitPrice' ? '㎡당 가격 낮은 순' : '최저입찰가 낮은 순' }}</small>
        <p
          v-if="!data.rows.length"
          class="notice"
        >
          검색 조건에 맞는 농지가 없습니다. <NuxtLink to="/search?status=all">전체 보기</NuxtLink>
        </p>
        <ol class="listings">
          <li
            v-for="l in data.rows"
            :key="l.id"
            :class="{ active: selected?.id === l.id }"
          >
            <NuxtLink
              :to="detailLink(l.id)"
              @focus="selectedId = l.id"
              @mouseenter="selectedId = l.id"
            >
              <strong>{{ regionName(l.region) }} {{ l.town }} · {{ l.land }}</strong>
              <small>{{ propertyTypes[l.propertyType ?? '0010'] }}{{ l.bundled ? ' · 일괄입찰' : '' }}</small>
              <small v-if="regionDesignation(l.region)">{{ regionDesignation(l.region) }}</small>
              <BidStatus
                :listing="l"
                :as-of="data.asOf"
                :sample="data.sample"
              />
              <span class="price">{{ won(l.price) }} <small>{{ l.priceLabel }}</small></span>
              <small v-if="pricePerSquareMeter(l) !== null">㎡당 {{ won(pricePerSquareMeter(l)) }}</small>
              <small>{{ l.area ? l.area.toLocaleString('ko-KR') + '㎡' : '면적 미확인' }} · {{ koreanDate(l.deadline) }} 마감</small>
            </NuxtLink>
          </li>
        </ol>
        <nav
          v-if="data.pages > 1 || page > 1"
          aria-label="검색 결과 페이지"
        >
          <NuxtLink
            v-if="page > 1"
            :to="{ query: { ...route.query, page: page - 1 } }"
          >이전</NuxtLink>
          {{ page }} 페이지
          <NuxtLink
            v-if="page < data.pages"
            :to="{ query: { ...route.query, page: page + 1 } }"
          >다음</NuxtLink>
        </nav>
      </div>
      <section
        class="plot-map"
        aria-label="농지 위치"
      >
        <div class="section-title">
          <span class="badge">{{ data.sample ? '지도 배치 예시' : '농지 위치' }}</span>
          <button
            type="button"
            class="action view-toggle"
            @click="mapOpen = false"
          >
            목록 보기
          </button>
        </div>
        <div
          v-if="data.sample"
          class="map-field"
        >
          <button
            v-for="l in data.rows"
            :key="l.id"
            type="button"
            class="map-pin"
            :class="l.id"
            :aria-pressed="selected?.id === l.id"
            @click="selectedId = l.id"
          >
            {{ won(l.price) }}
          </button>
          <p v-if="!data.rows.length">
            표시할 농지가 없습니다.
          </p>
        </div>
        <LazyRegionMap
          v-else-if="selected && (mapOpen || wide)"
          :rows="data.rows"
          :selected-id="selected.id"
          @select="selectedId = $event"
        />
        <p
          v-else
          class="notice"
        >
          표시할 농지가 없습니다.
        </p>
        <div
          v-if="selected"
          class="map-summary"
        >
          <div><strong>{{ regionName(selected.region) }} {{ selected.town }}</strong><br>{{ selected.priceLabel }} {{ won(selected.price) }}</div>
          <NuxtLink
            class="action"
            :to="detailLink(selected.id)"
          >상세 보기</NuxtLink>
        </div>
      </section>
    </div>
  </section>
</template>
