<script setup lang="ts">
import { regionName, won, koreanDate, pricePerSquareMeter } from '~~/shared/farmland'

import { designationEffectiveDate, designationSource, regionDesignation } from '~~/shared/region-designations'

const route = useRoute()
const { data, error, refresh } = await useFetch(() => `/api/listings/${encodeURIComponent(String(route.params.id))}` as const)
if (!data.value || error.value) throw createError({ statusCode: error.value?.statusCode ?? 404, statusMessage: 'Unable to load listing' })
const row = computed(() => data.value!.row)
useSeoMeta({ title: () => regionName(row.value.region) + ' ' + row.value.town + ' · 논밭지도' })

let resultTimer: ReturnType<typeof setInterval> | undefined
let refreshedAt = Date.now()
function refreshResult() {
  if (data.value?.sample || document.hidden || Date.now() - refreshedAt < 3600000) return
  refreshedAt = Date.now()
  void refresh()
}
onMounted(() => {
  resultTimer = setInterval(refreshResult, 3600000)
  document.addEventListener('visibilitychange', refreshResult)
})
onBeforeUnmount(() => {
  clearInterval(resultTimer)
  document.removeEventListener('visibilitychange', refreshResult)
})
</script>

<template>
  <article
    v-if="data"
    class="detail-panel"
  >
    <NuxtLink
      class="back"
      :to="{ path: '/search', query: route.query }"
    >← 검색 결과</NuxtLink>
    <div class="section-title">
      <h1>{{ regionName(row.region) }} {{ row.town }}</h1><span
        v-if="data.sample"
        class="badge"
      >예시 데이터</span>
    </div>
    <p>{{ row.land }}</p>
    <BidStatus
      :listing="row"
      :as-of="data.asOf"
      :sample="data.sample"
    />
    <dl class="facts">
      <dt>{{ row.priceLabel }}</dt><dd class="price">
        {{ won(row.price) }}
      </dd>
      <dt>공매 면적</dt><dd>{{ row.area ? row.area.toLocaleString('ko-KR') + '㎡' : '미확인' }}</dd>
      <template v-if="pricePerSquareMeter(row) !== null">
        <dt>㎡당 가격</dt><dd>{{ won(pricePerSquareMeter(row)) }}</dd>
      </template>
      <dt>입찰 마감</dt><dd>{{ koreanDate(row.deadline) }} {{ new Date(row.deadline).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }) }}</dd>
      <template v-if="row.bundled">
        <dt>매각 범위</dt><dd>일괄입찰 · 포함 물건은 공고 원문에서 확인</dd>
      </template>
      <dt>공고 출처</dt><dd>{{ row.source }}</dd>
      <dt>최근 확인</dt><dd>{{ koreanDate(row.checkedAt) }} {{ new Date(row.checkedAt).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }) }}</dd>
    </dl>
    <a
      v-if="row.url"
      class="action primary"
      :href="row.url"
      target="_blank"
      rel="noopener noreferrer"
    >공고 원문 보기 ↗</a>
    <h2>지역 정보</h2>
    <p v-if="regionDesignation(row.region)">
      {{ regionDesignation(row.region) }} · {{ designationEffectiveDate }} 시행
      <a :href="designationSource">행정안전부 지정 현황</a>
    </p>
    <p v-else>
      <a :href="designationSource">행정안전부 지정 현황</a>
    </p>
    <p v-if="data.residents">
      주민등록 인구 {{ data.residents.residents.toLocaleString('ko-KR') }}명 · {{ data.residents.month }} 기준
    </p>
    <p v-else>
      지역 인구 통계 수집 전입니다.
    </p>
    <h2>같은 시군구의 {{ row.land }} 거래 사례</h2>
    <ul v-if="data.nearby.length">
      <li
        v-for="t in data.nearby"
        :key="t.id"
      >
        {{ t.month }} · {{ t.town }} · {{ t.area }}㎡ · 실거래가 {{ won(t.price) }} · ㎡당 {{ won(Math.round(t.price / t.area)) }}
      </li>
    </ul>
    <p v-else>
      연결된 실거래 사례가 없습니다.
    </p>
  </article>
</template>
