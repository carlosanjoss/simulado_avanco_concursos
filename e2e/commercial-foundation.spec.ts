import { expect, test } from '@playwright/test'

test('landing apresenta proposta verificável e acesso aos preços', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /simulados de concurso com a sua apostila/i })).toBeVisible()
  await expect(page.getByText('+2.000 estudantes')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Gerar meu primeiro simulado' })).toHaveAttribute('href', '/sign-up')
  await page.getByRole('link', { name: 'Comparar planos' }).first().click()
  await expect(page).toHaveURL(/\/precos$/)
  await expect(page.getByRole('heading', { name: /escolha seu plano/i })).toBeVisible()
})

test('página de preços compara grátis e Pro', async ({ page }) => {
  await page.goto('/precos')
  await expect(page.getByRole('heading', { name: 'Grátis' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pro' })).toBeVisible()
  await expect(page.getByText('Contratação em breve', { exact: true })).toBeVisible()
  await expect(page.getByText(/novas assinaturas ainda não estão disponíveis/i)).toBeVisible()
  await expect(page.getByText("O pagamento será feito no checkout seguro do Asaas.")).toBeVisible()
  await expect(page.getByRole('link', { name: /comprar|assinar|contratar/i })).toHaveCount(0)
})

test('documentos legais são públicos', async ({ page }) => {
  await page.goto('/termos')
  await expect(page.getByRole('heading', { name: 'Termos de Uso' })).toBeVisible()
  await page.goto('/privacidade')
  await expect(page.getByRole('heading', { name: 'Política de Privacidade' })).toBeVisible()
  await expect(page.getByText(/exportar dados/i)).toBeVisible()
  await expect(page.getByText(/arquivar tira o material/i)).toBeVisible()
  await expect(page.locator('a[href^="mailto:"]')).toBeVisible()
})

test('recuperação de senha não revela se a conta existe', async ({ page }) => {
  await page.route('**/api/auth/forgot-password', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, message: 'Se a conta existir, enviaremos as instruções por e-mail.' }),
    })
  })
  await page.goto('/esqueci-senha')
  await page.getByLabel('E-mail').fill('pessoa@example.com')
  await page.getByRole('button', { name: 'Enviar instruções' }).click()
  await expect(page.getByText(/se a conta existir/i)).toBeVisible()
})

test('área privada redireciona visitantes para o login', async ({ page }) => {
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fdashboard/)
})
