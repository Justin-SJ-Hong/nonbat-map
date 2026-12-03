<script setup lang="ts">
import { regionName } from '~~/shared/farmland'

const props = defineProps<{ region: string, address: string }>()
// Regional viewports intentionally omit a parcel marker for unverified locations.
const bounds: Record<string, string> = {
  43760: '127.60,36.55,128.05,36.94',
  47730: '128.33,36.17,128.91,36.53'
}
const embed = computed(() => 'https://www.openstreetmap.org/export/embed.html?layer=mapnik&bbox=' + bounds[props.region])
</script>

<template>
  <div class="region-map">
    <iframe
      :src="embed"
      loading="lazy"
      :title="regionName(region) + ' 지역 지도'"
      referrerpolicy="no-referrer"
    />
    <small>{{ regionName(region) }} 일대 · 필지 좌표 미확인</small>
    <a
      :href="'https://map.kakao.com/link/search/' + encodeURIComponent(regionName(region) + ' ' + address)"
      target="_blank"
      rel="noopener noreferrer"
    >주소로 지도 검색 ↗</a>
  </div>
</template>
