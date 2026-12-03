<script setup lang="ts">
import { bidStatus, type Listing } from '~~/shared/farmland'

const props = defineProps<{
  listing: Pick<Listing, 'status' | 'deadline'>
  asOf: string
  sample: boolean
}>()

const now = ref(Date.parse(props.asOf))
const state = computed(() => bidStatus(props.listing, now.value))
let timer: ReturnType<typeof setTimeout> | undefined

function schedule() {
  clearTimeout(timer)
  if (props.sample) {
    now.value = Date.parse(props.asOf)
    return
  }
  now.value = Date.now()
  const remaining = Date.parse(props.listing.deadline) - now.value
  if (remaining > 0) timer = setTimeout(schedule, Math.min(remaining, 2147483647))
}

onMounted(() => {
  schedule()
  window.addEventListener('focus', schedule)
  document.addEventListener('visibilitychange', schedule)
})
watch(() => [props.listing.deadline, props.listing.status, props.asOf, props.sample], schedule)
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('focus', schedule)
  document.removeEventListener('visibilitychange', schedule)
})
</script>

<template>
  <span
    class="bid-status"
    aria-live="polite"
  >
    <span>입찰 상태 · {{ state.bidding }}</span>
    <span>입찰 결과 · {{ state.result }}</span>
  </span>
</template>
