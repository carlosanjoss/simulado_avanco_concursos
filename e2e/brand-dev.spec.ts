import { expect, test } from '@playwright/test'

test('a nova página conserva o logotipo original e funciona na largura de celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Simulados de concurso com a sua apostila' })).toBeVisible()
  const logo = page.locator('header').getByRole('img', { name: 'Avanço Simulados' })
  await expect(logo).toBeVisible()
  await expect(logo).toHaveAttribute('src', /avanco-logo\.png/)
  await expect.poll(() => logo.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await expect(page.getByRole('link', { name: 'Gerar meu primeiro simulado' })).toHaveAttribute('href', '/sign-up')
  await page.getByRole('button', { name: 'Ativar modo escuro' }).click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  expect(await logo.evaluate(image => getComputedStyle(image).filter)).toBe('none')
  await page.getByRole('link', { name: 'Testar uma questão' }).click()
  await page.getByRole('radio', { name: 'C) R$ 440' }).check()
  await page.getByRole('button', { name: 'Conferir resposta' }).click()
  await expect(page.getByRole('status')).toContainText('Você acertou!')
  await page.getByText('Trecho do material demonstrativo').click()
  await expect(page.getByText('Porcentagem · Página 1')).toBeVisible()
})

test('o painel oferece retomar antes das métricas', async ({ page }) => {
  const fixturePath = process.env.E2E_DASHBOARD_FIXTURE_PATH
  test.skip(!fixturePath, 'A prévia de teste precisa de um painel de usuário sintético.')
  await page.route('**/api/auth/me', route => route.fulfill({ json: { user: { id: 'fixture', email: 'fixture@example.com', name: 'Estudante', isAdmin: false } } }))
  await page.goto(fixturePath!)
  await expect(page.getByRole('heading', { name: 'Hoje', exact: true })).toBeVisible()
  await expect(page.getByText('Você parou na questão 4 de 10.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Continuar simulado', exact: true })).toHaveAttribute('href', '/dashboard/simulado/quiz-dash-test')
  const nextBounds = await page.getByRole('heading', { name: 'Porcentagem', exact: true }).first().boundingBox()
  const metrics = await page.getByText('Média de acertos').boundingBox()
  expect(nextBounds?.y).toBeLessThan(metrics?.y ?? 0)
})

