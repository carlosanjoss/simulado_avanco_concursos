import { expect, test } from '@playwright/test'

const publicPages = [
  '/', '/precos', '/termos', '/privacidade', '/exemplo', '/sign-in', '/sign-up', '/esqueci-senha',
  '/redefinir-senha', '/verificar-email', '/esta-pagina-nao-existe',
]
const privatePages = [
  '/dashboard', '/dashboard/assinatura', '/dashboard/caderno-erros', '/dashboard/editais',
  '/dashboard/hoje', '/dashboard/materiais', '/dashboard/materias', '/dashboard/novo', '/dashboard/perfil',
  '/dashboard/planos', '/dashboard/questoes', '/dashboard/relatorios', '/dashboard/simulado/fixture',
  '/dashboard/simulado/fixture/editar', '/dashboard/admin/curadoria', '/dashboard/admin/financeiro',
  '/dashboard/admin/usuarios',
]

for (const path of publicPages) {
  test('Marca-página em largura de celular: ' + path, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 820 })
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    const heading = page.getByRole('heading', { level: 1 }).first()
    await expect(heading).toBeVisible()
    expect(await heading.evaluate(element => getComputedStyle(element).fontFamily)).toContain('Manrope')
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
}

test('as fontes da marca são públicas antes do login', async ({ request }) => {
  for (const file of ['manrope.woff2', 'source.woff2']) {
    const response = await request.get('/fonts/' + file, { maxRedirects: 0 })
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toMatch(/font|woff2/)
    expect((await response.body()).subarray(0, 4).toString()).toBe('wOF2')
  }
})

test('as rotas do painel continuam protegidas para visitantes', async ({ request }) => {
  for (const path of privatePages) {
    await test.step(path, async () => {
      const response = await request.get(path, { maxRedirects: 0 })
      expect(response.status()).toBe(307)
      const redirect = new URL(response.headers().location, response.url())
      expect(redirect.pathname).toBe('/sign-in')
      expect(redirect.searchParams.get('redirect')).toBe(path)
    })
  }
})

const fixturePath = process.env.E2E_BRAND_ROUTE_FIXTURE_PATH
const panels = ['dashboard', 'hoje', 'novo', 'materiais', 'materias', 'questoes', 'relatorios', 'planos', 'caderno-erros', 'editais', 'perfil', 'simulado', 'editar', 'curadoria', 'usuarios', 'aviso-pro']

for (const panel of panels) {
  test('Interface autenticada sintética em modo escuro: ' + panel, async ({ page }) => {
    test.skip(!fixturePath, 'A fixture de interface só existe no ambiente local de teste.')
    await page.setViewportSize({ width: 390, height: 820 })
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/auth/me')) await route.fulfill({ json: { user: { id: 'fixture', email: 'fixture@example.com', name: 'Estudante teste', isAdmin: true } } })
      else if (path === '/api/admin/users') await route.fulfill({ json: { users: [], pagination: { total: 0, pages: 1 } } })
      else await route.fulfill({ json: { success: true, items: [], users: [], invites: [], materials: [], notices: [], providers: [], remaining: 2, progress: null, active: null } })
    })
    await page.goto(fixturePath + '?panel=' + panel, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    const menuButton = page.getByRole('button', { name: 'Abrir menu' })
    const hasMenu = await menuButton.isVisible()
    if (hasMenu) await menuButton.click()
    const logo = hasMenu
      ? page.getByRole('dialog').getByRole('img', { name: 'Avanço Simulados' })
      : page.getByRole('img', { name: 'Avanço Simulados' }).first()
    await expect(logo).toBeVisible()
    await expect(logo).toHaveAttribute('src', /avanco-logo\.png/)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    if (panel === 'usuarios') {
      await expect(page.getByRole('heading', { name: 'Contas cadastradas' })).toBeVisible()
      const emptyAccountTable = page.getByText('Nenhum usuário encontrado.', { exact: true })
      await expect(emptyAccountTable).toBeVisible()
      await expect(emptyAccountTable).toBeInViewport()
      expect(await emptyAccountTable.evaluate(element => getComputedStyle(element).textAlign)).toBe('start')
      await expect(page.getByText('Deslize a tabela para ver as ações da conta.')).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Feedbacks de questões' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Convites pendentes' })).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Convidar usuário' })).toHaveCount(0)
    }
    if (panel === 'dashboard') {
      await expect(page.getByRole('navigation', { name: 'Menu móvel' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Gerenciar usuários' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('navigation', { name: 'Menu móvel' })).toBeHidden()
    }
  })
}

test('o índice dos documentos abre a seção escolhida', async ({ page }) => {
  await page.goto('/termos')
  await page.getByRole('navigation', { name: 'Nesta página' }).getByRole('link', { name: '4. Planos e cobrança' }).click()
  await expect(page).toHaveURL(/#secao-4$/)
  await expect(page.getByRole('heading', { name: '4. Planos e cobrança', exact: true })).toBeInViewport()
})

test('a área de acesso usa o novo painel sem mudar o formulário', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 880 })
  await page.goto('/sign-up')
  await expect(page.getByText('Estude a partir do seu material.', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Criar sua conta' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Criar conta' })).toBeDisabled()
})

test('nomes longos não alargam a barra lateral nem invadem o relatório', async ({ page }) => {
  test.skip(!fixturePath, 'A fixture de interface só existe no ambiente local de teste.')
  await page.route('**/api/auth/me', route => route.fulfill({ json: {
    user: { id: 'fixture', email: 'fixture@example.test', name: 'Estudante com um nome muito longo para testar o menu do painel', isAdmin: false },
  } }))
  for (const width of [1100, 1280, 1440]) {
    await page.setViewportSize({ width, height: 780 })
    await page.goto(fixturePath + '?panel=relatorios')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const rail = page.getByRole('complementary', { name: 'Barra lateral' })
    await expect(rail).toBeVisible()
    expect(await rail.evaluate(element => {
      const limit = element.getBoundingClientRect().right
      return [...element.querySelectorAll('a, button, .work-rail-foot')].every(control => control.getBoundingClientRect().right <= limit + 0.5)
    })).toBe(true)
    await expect(page.getByRole('button', { name: 'Sair da conta' })).toBeVisible()
  }
  await page.setViewportSize({ width: 390, height: 780 })
  await page.getByRole('button', { name: 'Abrir menu' }).click()
  await expect(page.getByRole('navigation', { name: 'Menu móvel' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('navigation', { name: 'Menu móvel' })).toBeHidden()
})

test('o documento legal recolhe o índice em 320 px sem perder as âncoras', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 810 })
  await page.goto('/privacidade')
  await expect(page.getByRole('heading', { name: 'Política de Privacidade', exact: true })).toBeVisible()
  await page.locator('summary').filter({ hasText: 'Nesta página' }).click()
  await page.getByRole('link', { name: '2. PDFs e conteúdo de estudo' }).click()
  await expect(page).toHaveURL(/#secao-2$/)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('a marca e o menu permanecem acessíveis a 320 px', async ({ page }) => {
  test.skip(!fixturePath, 'O painel depende de dados locais de teste.')
  await page.setViewportSize({ width: 320, height: 800 })
  await page.route('**/api/auth/me', route => route.fulfill({ json: { user: {
    id: 'fixture', email: 'fixture@example.test', name: 'Estudante com nome longo', isAdmin: false,
  } } }))
  await page.goto(fixturePath + '?panel=dashboard')
  await expect(page.getByRole('link', { name: 'Início da área de estudos' })).toBeVisible()
  const open = page.getByRole('button', { name: 'Abrir menu' })
  await open.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('o painel usa a identidade azul e amarela da campanha da Avanço', async ({ page }) => {
  test.skip(!fixturePath, 'O painel usa a fixture local de teste.')
  await page.setViewportSize({ width: 1280, height: 830 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.route('**/api/auth/me', route => route.fulfill({ json: { user: {
    id: 'fixture', email: 'fixture@example.test', name: 'Estudante de teste', isAdmin: false,
  } } }))
  await page.goto(fixturePath + '?panel=dashboard')
  const rail = page.getByRole('complementary', { name: 'Barra lateral' })
  await expect(rail).toHaveCSS('background-color', 'rgb(7, 23, 51)')
  await expect(rail.getByRole('link', { name: 'Criar simulado' })).toHaveCSS('background-color', 'rgb(255, 207, 0)')
  await expect(rail.getByRole('link', { name: 'Início', exact: true })).toHaveCSS('background-color', 'rgb(11, 74, 191)')
})
