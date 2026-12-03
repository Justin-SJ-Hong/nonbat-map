import { expect, test } from '@nuxt/test-utils/playwright'

test('search and detail work without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 780 } })
  try {
    const page = await context.newPage()
    await page.goto(baseURL!)
    await page.getByLabel('지역', { exact: true }).selectOption('43')
    await page.getByLabel('최대 예산').fill('1280')
    await page.getByRole('button', { name: '농지 검색' }).click()
    await expect(page.getByRole('heading', { name: '농지 1건' })).toBeVisible()
    await page.locator('.listings a').click()
    await expect(page.getByRole('heading', { name: '충청북도 괴산군 청천면' })).toBeVisible()
    await page.getByRole('link', { name: '검색 결과' }).click()
    await expect(page.getByLabel('최대 예산')).toHaveValue('1280')
    await expect(page.getByLabel('지역', { exact: true })).toHaveValue('43')
  } finally {
    await context.close()
  }
})

test('mobile map selects a different listing', async ({ page, goto }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await goto('/search', { waitUntil: 'hydration' })
  await page.getByRole('button', { name: '지도 보기' }).click()
  await page.getByRole('button', { name: '2,400만 원' }).click()
  await expect(page.locator('.map-summary')).toContainText('괴산군 불정면')
})
