import { expect, test } from '@playwright/test'

const fixture = process.env.E2E_BRAND_ROUTE_FIXTURE_PATH
const demoUser = { user: { id: 'fixture', email: 'fixture@example.test', name: 'Estudante Teste', isAdmin: false } }

test('o foco visível no CTA da capa tem contraste com o azul-marinho', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await page.keyboard.press('Tab')
  const action = page.getByRole('link', { name: 'Testar uma questão' })
  await action.focus()
  const ratio = await action.evaluate((element) => {
    const channel = (value: number) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
    const light = (color: string) => {
      const [r, g, b] = (color.match(/\d+(\.\d+)?/g) || []).map((value) => channel(Number(value) / 255))
      return .2126 * r + .7152 * g + .0722 * b
    }
    if (!element.matches(':focus-visible')) return 0
    const front = light(getComputedStyle(element).outlineColor)
    const back = light(getComputedStyle(element.closest('.cover-hero')!).backgroundColor)
    return (Math.max(front, back) + .05) / (Math.min(front, back) + .05)
  })
  expect(ratio).toBeGreaterThanOrEqual(3)
})

test.describe('rede e botões com dados sintéticos', () => {
  test.skip(!fixture, 'Requer a tela local com dados sintéticos.')
  test('uma consulta de sessão indisponível tem saída e permite recuperar o painel', async ({ page }) => {
    let calls = 0
    await page.route('**/api/auth/me', route => ++calls === 1 ? route.fulfill({ status: 503, json: { error: 'temporary' } }) : route.fulfill({ json: demoUser }))
    await page.goto(fixture + '?panel=dashboard')
    await expect(page.getByRole('alert').filter({ hasText: 'A sessão não pôde ser verificada' })).toContainText('A sessão não pôde ser verificada')
    await page.getByRole('button', { name: 'Tentar novamente' }).click()
    await expect(page.getByRole('heading', { name: 'Hoje', exact: true })).toBeVisible()
    expect(calls).toBe(2)
  })
  test('o resultado atrasado dos materiais não sobrescreve o filtro selecionado', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await page.route('**/api/auth/me', route => route.fulfill({ json: demoUser }))
    const fixtureMaterial = { id: 'pdf-fixture', fileSize: 1000, totalPages: 5, ocrPages: 0, ocrLanguage: null, ocrConfidence: null, lastUsedAt: null, createdAt: '2026-12-10' }
    let releaseOld: () => void = () => {}
    const oldResponse = new Promise<void>(resolve => { releaseOld = resolve })
    await page.route('**/api/materials?*', async route => {
      const archived = new URL(route.request().url()).searchParams.get('archived') === 'true'
      if (!archived) await oldResponse
      try { await route.fulfill({ json: { materials: [{ ...fixtureMaterial, fileName: archived ? 'Apostila arquivada.pdf' : 'Lista anterior.pdf', archivedAt: archived ? '2026-12-10' : null }] } }) } catch {}
    })
    try {
      await page.goto(fixture + '?panel=materiais')
      await page.getByRole('button', { name: 'Mostrar arquivados' }).click()
      await expect(page.getByRole('heading', { name: 'Apostila arquivada.pdf' })).toBeVisible()
      releaseOld()
      await expect(page.getByRole('heading', { name: 'Lista anterior.pdf' })).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    } finally { releaseOld() }
  })
  test('pode reenviar as preferências de estudo depois de perder a conexão', async ({ page }) => {
    await page.route('**/api/auth/me', route => route.fulfill({ json: demoUser }))
    let sends = 0
    await page.route('**/api/study-plan', route => {
      if (route.request().method() !== 'PUT') return route.fulfill({ json: { success: true } })
      sends++
      return sends === 1 ? route.abort('internetdisconnected') : route.fulfill({ json: { success: true } })
    })
    await page.goto(fixture + '?panel=planos')
    await page.getByRole('button', { name: 'Configurar rotina' }).click()
    const button = page.getByRole('button', { name: /salvar e recalcular/i })
    await button.click()
    await expect(button).toBeEnabled()
    await expect(page.getByText('Não foi possível salvar as preferências.')).toBeVisible()
    await button.click()
    await expect(page.getByText('Plano recalculado com suas preferências.')).toBeVisible()
    expect(sends).toBe(2)
  })
})

test('o cronômetro não repete uma finalização recusada sem ação do usuário', async ({ page }) => {
  const timedPath = process.env.E2E_TIMED_QUIZ_FIXTURE_PATH
  test.skip(!timedPath, 'Requer a prova cronometrada sintética.')
  await page.route('**/api/auth/me', route => route.fulfill({ json: demoUser }))
  let finalRequests = 0
  await page.route('**/api/tentativa**', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { progress: {
      tentativaId: 'fixture-attempt', currentIndex: 0, elapsedSeconds: 62, respostas: {},
      selectedAnswers: {}, evaluations: {}, markedQuestions: [], completed: false,
    } } })
    if (!route.request().postDataJSON().isFinal) return route.fulfill({ json: { success: true, tentativaId: 'fixture-attempt' } })
    finalRequests++
    return finalRequests === 1 ? route.fulfill({ status: 503, json: { error: 'Serviço temporariamente indisponível' } }) :
      route.fulfill({ json: { success: true, pontuacao: 0, percentual: 0, durationSeconds: 62, evaluations: {} } })
  })
  await page.goto(timedPath!)
  const retry = page.getByRole('button', { name: 'Tentar finalizar novamente' })
  await expect(retry).toBeVisible()
  // Exercise two subsequent real clock ticks, not only the first failure.
  await page.waitForTimeout(2_200)
  expect(finalRequests).toBe(1)
  await retry.click()
  await expect(page.getByText('Simulado concluído!', { exact: true }).first()).toBeVisible()
  expect(finalRequests).toBe(2)
})
