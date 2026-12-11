import { expect, test } from '@playwright/test'

test('the tournament card opens Google Forms without changing the selected venue', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-11T10:00:00Z'))
  await page.route('https://docs.google.com/forms/d/e/**', route => route.fulfill({
    contentType: 'text/html',
    body: '<h1>Family tournament registration</h1>',
  }))

  const response = await page.goto('/tickets?venue=cafe-des-stagiaires&lang=en')
  expect(response?.headers()['content-security-policy']).toContain('https://docs.google.com/forms/d/e/')
  const venue = page.getByRole('radio', { name: /Vrena Thao Dien/i })
  await expect(venue).toHaveAttribute('aria-checked', 'true')
  const card = page.getByRole('button', { name: /Laser Limbo Family VR Tournament/i })

  await card.click()
  const dialog = page.getByRole('dialog', { name: 'Laser Limbo Family VR Tournament' })
  await expect(dialog.getByRole('link', { name: 'Open Google Form in a new tab' }))
    .toHaveAttribute('href', 'https://forms.gle/qgwPZPRjrYhg4D3s5')
  await expect(dialog.frameLocator('iframe').getByRole('heading', { name: 'Family tournament registration' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close registration' }).click()
  await expect(dialog).toBeHidden()
  await expect(venue).toHaveAttribute('aria-checked', 'true')
  await expect(card).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
