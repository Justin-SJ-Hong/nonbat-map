import { expect, test } from '@nuxt/test-utils/playwright'

test('search and detail work without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 780 } })
  try {
    const page = await context.newPage()
    await page.goto(baseURL!)
    await page.getByLabel('시도', { exact: true }).selectOption('43')
    await page.getByLabel('최대 예산').fill('1280')
    await page.getByRole('button', { name: '농지 검색' }).click()
    await expect(page.getByRole('heading', { name: '농지 1건' })).toBeVisible()
    await page.locator('.listings a').click()
    await expect(page.getByRole('heading', { name: '충청북도 괴산군 청천면' })).toBeVisible()
    await page.getByRole('link', { name: '검색 결과' }).click()
    await expect(page.getByLabel('최대 예산')).toHaveValue('1280')
    await expect(page.getByLabel('시도', { exact: true })).toHaveValue('43')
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

test('province selection filters districts, resets a previous district and persists both fields', async ({ page, goto }) => {
  await goto('/search?region=43760', { waitUntil: 'hydration' })
  const province = page.getByLabel('시도', { exact: true })
  const district = page.getByLabel('시군구', { exact: true })
  await expect(province).toHaveValue('43')
  await expect(district).toHaveValue('43760')
  await province.selectOption('41')
  await expect(district).toHaveValue('')
  await expect(district.locator('option[value="43760"]')).toHaveCount(0)
  await district.selectOption('41111')
  await page.getByRole('button', { name: '농지 검색' }).click()
  await expect(province).toHaveValue('41')
  await expect(district).toHaveValue('41111')
  await page.reload()
  await expect(province).toHaveValue('41')
  await expect(district).toHaveValue('41111')
  await province.selectOption('')
  await expect(district).toBeDisabled()
  await page.getByRole('button', { name: '농지 검색' }).click()
  await expect(page.getByRole('heading', { name: '농지 5건' })).toBeVisible()
})

test('all statuses include historical listings and the filter survives a detail visit', async ({ page, goto }) => {
  await goto('/search', { waitUntil: 'hydration' })
  await page.getByLabel('입찰 상태', { exact: true }).selectOption('all')
  await page.getByRole('button', { name: '농지 검색' }).click()
  await expect(page.getByRole('heading', { name: '농지 6건' })).toBeVisible()
  await page.locator('.listings a').filter({ hasText: '문광면' }).click()
  await expect(page.locator('.detail-panel .bid-status')).toContainText('입찰 마감')
  await page.getByRole('link', { name: '검색 결과' }).click()
  await expect(page.getByLabel('입찰 상태', { exact: true })).toHaveValue('all')
  await expect(page.getByRole('heading', { name: '농지 6건' })).toBeVisible()
})
