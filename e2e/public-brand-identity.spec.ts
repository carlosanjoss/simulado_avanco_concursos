import { expect, test } from '@playwright/test'

for (const width of [1440, 390, 320]) {
  test('Marca oficial e demonstração acessível a ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.locator('.exam-home-header')).toHaveCSS('border-top-color', 'rgb(241, 196, 15)')
    await expect(page.locator('.exam-paper')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    const art = page.getByRole('img', { name: /Livros, agenda e notebook/ })
    await expect.poll(() => art.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.getByRole('link', { name: 'Testar uma questão' }).click()
    await expect(page).toHaveURL(/#recursos$/)
    await page.getByRole('radio', { name: 'C) R$ 440' }).check()
    await page.getByRole('button', { name: 'Conferir resposta' }).click()
    await expect(page.getByRole('status')).toContainText('Você acertou!')
  })
}
