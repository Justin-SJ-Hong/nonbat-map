import { expect, test } from '@nuxt/test-utils/playwright'

test('shows the home page and remembers the screen theme', async ({ page, goto }) => {
  await goto('/', { waitUntil: 'hydration' })
  await expect(page).toHaveTitle('논밭지도')

  const theme = page.getByRole('combobox', { name: '화면 테마' })
  await theme.selectOption('dark')
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await expect(theme).toHaveCSS('background-color', 'rgb(36, 51, 42)')

  await page.reload()
  await expect(theme).toHaveValue('dark')

  await theme.selectOption('light')
  await expect(page.locator('html')).toHaveClass(/\blight\b/)
  await expect(theme).toHaveCSS('background-color', 'rgb(255, 255, 255)')
})
