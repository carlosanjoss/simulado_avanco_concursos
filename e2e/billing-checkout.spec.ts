import { expect, test } from '@playwright/test'

test('preços públicos não oferecem checkout externo nem exibem o provedor anterior', async ({ page }) => {
  await page.goto('/precos')
  await expect(page.getByText('Novas assinaturas ainda não estão disponíveis.')).toBeVisible()
  await expect(page.getByText(/Nuvemshop|Nuvem Pago/i)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Assinar (mensal|anual)/ })).toHaveCount(0)
  await expect(page.getByText('O pagamento será feito no checkout seguro do Asaas.')).toBeVisible()
})

const enabled = process.env.E2E_RUN_BILLING === '1'
  && Boolean(process.env.E2E_FREE_EMAIL && process.env.E2E_FREE_PASSWORD)



test('usuário autenticado inicia checkout mensal uma única vez e chega ao estado pendente', async ({ page }) => {
  test.skip(!enabled, 'Defina E2E_RUN_BILLING e as credenciais de uma conta piloto Grátis.')
  await page.goto('/sign-in')
  await page.getByLabel('E-mail').fill(process.env.E2E_FREE_EMAIL!)
  await page.getByLabel('Senha').fill(process.env.E2E_FREE_PASSWORD!)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(/\/dashboard/)
  await page.goto('/dashboard/assinatura')

  await page.getByRole('button', { name: 'Testar checkout Asaas' }).click()
  await expect(page.getByRole('dialog', { name: 'Revise sua assinatura' })).toBeVisible()
  await expect(page.getByText('Use somente os dados de cartão de teste do Asaas.')).toBeVisible()

  const popupPromise = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Ir para pagamento seguro' }).click()
  const checkout = await popupPromise
  await checkout.waitForLoadState('domcontentloaded')

  await expect(checkout).toHaveURL(/sandbox\.asaas\.com\/checkoutSession\/show/)
  await expect(page).toHaveURL(/\/dashboard\/assinatura\?sandbox=asaas&payment=pending/)
  await expect(page.getByText('Aguardando confirmação do pagamento')).toBeVisible()
})
