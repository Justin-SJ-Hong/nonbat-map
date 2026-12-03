<script setup lang="ts">
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { won, type Listing } from '~~/shared/farmland'

const props = defineProps<{ rows: Listing[], selectedId: string }>()
const emit = defineEmits<{ select: [id: string] }>()
const container = ref<HTMLElement>()
const { data, status, error, refresh } = await useFetch('/api/map/locations', {
  query: computed(() => ({ ids: props.rows.map(row => row.id).join(',') })),
  server: false, lazy: true
})
const selectedLocation = computed(() => data.value?.locations.find(location => location.id === props.selectedId))
const markers = new Map<string, L.Marker>()
let map: L.Map | undefined
let resizeObserver: ResizeObserver | undefined

function selectMarker() {
  for (const [id, marker] of markers) marker.getElement()?.classList.toggle('is-selected', id === props.selectedId)
  const selected = markers.get(props.selectedId)
  if (selected && map && !map.getBounds().contains(selected.getLatLng())) map.panTo(selected.getLatLng(), { animate: false })
}

function renderMarkers() {
  if (!map) return
  for (const marker of markers.values()) marker.remove()
  markers.clear()
  for (const location of data.value?.locations ?? []) {
    const row = props.rows.find(item => item.id === location.id)
    if (!row) continue
    const label = document.createElement('span')
    label.textContent = won(row.price)
    const marker = L.marker([location.latitude, location.longitude], {
      icon: L.divIcon({ html: label, className: 'parcel-marker', iconSize: [112, 36], iconAnchor: [56, 18] }),
      keyboard: true, title: location.address
    }).addTo(map)
    marker.getElement()?.setAttribute('aria-label', location.address + ' ' + won(row.price))
    marker.on('click', () => emit('select', location.id))
    markers.set(location.id, marker)
  }
  if (markers.size) map.fitBounds(L.featureGroup([...markers.values()]).getBounds(), { padding: [65, 40], maxZoom: 16, animate: false })
  selectMarker()
}

function resize() {
  map?.invalidateSize({ animate: false })
}

onMounted(() => {
  if (!container.value) return
  map = L.map(container.value, { zoomControl: true, scrollWheelZoom: false }).setView([36.2, 127.8], 7)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map)
  renderMarkers()
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(container.value)
  }
  window.addEventListener('resize', resize)
})
watch(() => data.value, renderMarkers)
watch(() => props.selectedId, selectMarker)
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', resize)
  map?.remove()
})
</script>

<template>
  <div class="region-map">
    <div
      ref="container"
      class="parcel-map"
      role="region"
      aria-label="농지 위치 지도"
    />
    <p
      v-if="status === 'pending'"
      role="status"
    >
      공고 주소의 위치를 확인하고 있습니다.
    </p>
    <p
      v-else-if="error || data?.unavailable"
      role="status"
    >
      위치 정보를 불러오지 못했습니다.
      <button
        type="button"
        class="action"
        @click="refresh()"
      >
        다시 확인
      </button>
    </p>
    <p
      v-else-if="!data?.configured && !data?.locations.length"
      role="status"
    >
      위치 정보를 준비하고 있습니다.
    </p>
    <small v-else>{{ data?.locations.length ?? 0 }}개 위치 표시 · 현재 페이지 기준</small>
    <p v-if="data && !selectedLocation && status !== 'pending'">
      선택한 공고의 지번 위치를 확인하지 못했습니다.
    </p>
    <small v-if="selectedLocation">주소 기준 위치 · 브이월드 지오코더 · 필지 경계는 공고 원문에서 확인하세요.</small>
    <a
      v-if="selectedLocation"
      :href="'https://map.kakao.com/link/map/' + encodeURIComponent(selectedLocation.address) + ',' + selectedLocation.latitude + ',' + selectedLocation.longitude"
      target="_blank"
      rel="noopener noreferrer"
    >선택한 위치 크게 보기 ↗</a>
  </div>
</template>
