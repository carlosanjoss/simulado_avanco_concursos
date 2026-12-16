import { expect, test } from '@playwright/test'

test('cadastro grátis sem convite envia para confirmação por e-mail', async ({ page }) => {
  await page.route('**/api/auth/signup', async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ email: 'aluno@example.com', termsAccepted: true })
    expect(route.request().postDataJSON()).not.toHaveProperty('token')
    await route.fulfill({ json: { verificationRequired: true, emailSent: true } })
  })
  await page.goto('/precos')
  await page.getByRole('link', { name: 'Criar conta grátis' }).click()
  await expect(page).toHaveURL(/\/sign-up$/)
  await expect(page.getByRole('heading', { name: 'Criar sua conta' })).toBeVisible()
  await page.getByLabel('Nome', { exact: true }).fill('Aluna Teste')
  await page.getByLabel('E-mail', { exact: true }).fill('aluno@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('senha-teste-123')
  await page.getByLabel('Confirmar senha', { exact: true }).fill('senha-teste-123')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Confira seu e-mail' })).toBeVisible()
  await expect(page.getByText('aluno@example.com')).toBeVisible()
})

test('link de convite legado continua abrindo o formulário', async ({ page }) => {
  await page.goto('/sign-up?token=convite-de-teste')
  await expect(page.getByLabel('E-mail (do convite)')).toBeVisible()
})

test('simulado demonstrativo pode ser respondido sem cadastro', async ({ page }) => {
  await page.goto('/precos')
  await page.getByRole('link', { name: 'Ver simulado de exemplo' }).click()
  await expect(page).toHaveURL(/\/exemplo$/)
  await expect(page.getByRole('heading', { name: 'Simulado de exemplo' })).toBeVisible()
  const submit = page.getByRole('button', { name: 'Conferir resposta' })
  await expect(submit).toBeDisabled()
  await page.getByRole('radio', { name: 'A) R$ 400' }).check()
  await submit.click()
  await expect(page.getByRole('status')).toContainText('A resposta correta é C) R$ 440.')
  await page.getByText('Trecho do material demonstrativo').click()
  await expect(page.getByText('Porcentagem · Página 1')).toBeVisible()
  await expect(page.locator('blockquote')).toContainText('o segundo é calculado sobre o valor que resultou do primeiro')
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await page.getByRole('radio', { name: 'C) R$ 440' }).check()
  await submit.click()
  await expect(page.getByRole('status')).toContainText('Você acertou!')
})

test('rótulo e botão do plano grátis têm contraste de texto AA no modo escuro', async ({ page }) => {
  await page.goto('/precos')
  await page.getByRole('button', { name: 'Ativar modo escuro' }).click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  for (const element of [
    page.getByRole('heading', { name: 'Grátis', exact: true }),
    page.getByRole('link', { name: 'Criar conta grátis' }),
  ]) {
    await expect.poll(() => element.evaluate(node => {
      const parseRgb = (value: string) => (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
      const luminance = (colors: number[]) => colors.map(component => {
        const value = component / 255
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      }).reduce((total, value, index) => total + value * [0.2126, 0.7152, 0.0722][index], 0)
      const foreground = luminance(parseRgb(getComputedStyle(node).color))
      let surface: Element | null = node
      let fill = 'rgb(255, 255, 255)'
      while (surface) {
        const color = getComputedStyle(surface).backgroundColor
        if (color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)') {
          fill = color
          break
        }
        surface = surface.parentElement
      }
      const background = luminance(parseRgb(fill))
      return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
    })).toBeGreaterThanOrEqual(4.5)
  }
})

test('em uma tela estreita, ler os documentos não marca o consentimento', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/sign-up')
  const checkbox = page.getByRole('checkbox')
  await expect(checkbox).not.toBeChecked()
  for (const name of ['Termos de Uso', 'Política de Privacidade']) {
    const popupPromise = page.waitForEvent('popup')
    await page.getByRole('link', { name }).click()
    const popup = await popupPromise
    await expect(popup.getByRole('heading', { name, exact: true })).toBeVisible()
    await popup.close()
    await expect(checkbox).not.toBeChecked()
  }
  await expect(page.getByRole('button', { name: 'Criar conta', exact: true })).toBeDisabled()
  await checkbox.check()
  await expect(page.getByRole('button', { name: 'Criar conta', exact: true })).toBeEnabled()
})

test('cadastro permite tentar reenviar antes de fazer login e mostra indisponibilidade', async ({ page }) => {
  await page.route('**/api/auth/signup', (route) => route.fulfill({ json: { verificationRequired: true, emailSent: false } }))
  await page.route('**/api/auth/resend-verification', (route) => {
    expect(route.request().postDataJSON()).toEqual({ email: 'aluno@example.com' })
    return route.fulfill({ status: 503, json: { error: 'Reenvio indisponível no momento.' } })
  })
  await page.goto('/sign-up')
  await page.getByLabel('Nome', { exact: true }).fill('Aluna Teste')
  await page.getByLabel('E-mail', { exact: true }).fill('aluno@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('senha-teste-123')
  await page.getByLabel('Confirmar senha', { exact: true }).fill('senha-teste-123')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Confira seu e-mail' })).toBeVisible()
  await expect(page.getByText(/Se for preciso confirmar a conta/)).toBeVisible()
  await expect(page.getByText(/Conta criada, mas o e-mail não foi enviado/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Reenviar confirmação de e-mail' }).click()
  await expect(page.getByRole('status')).toContainText('O reenvio está indisponível')
  await page.getByRole('link', { name: 'Ir para o login' }).click()
  await expect(page.getByRole('link', { name: 'Criar conta grátis' })).toBeVisible()
  await expect(page.getByText(/acesso por convite/i)).toHaveCount(0)
})
