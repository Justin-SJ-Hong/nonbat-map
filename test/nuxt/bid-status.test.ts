import { expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import BidStatus from '../../app/components/BidStatus.vue'

it('updates an already-open screen at the deadline and shows a later result independently', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-20T07:59:59Z'))
  const listing = { status: 'open' as const, deadline: '2026-12-20T08:00:00Z' }
  const component = mount(BidStatus, { props: { listing, asOf: new Date().toISOString(), sample: false } })
  try {
    expect(component.text()).toContain('입찰 진행 중')
    await vi.advanceTimersByTimeAsync(1000)
    await nextTick()
    expect(component.text()).toContain('입찰 마감')
    expect(component.text()).toContain('결과 확인 대기')
    await component.setProps({ listing: { ...listing, status: 'awarded' } })
    expect(component.text()).toContain('낙찰 확정')
  } finally {
    component.unmount()
    vi.useRealTimers()
  }
})
