import { expect, test } from '@playwright/test'

const fixturePath = process.env.E2E_QUIZ_FIXTURE_PATH
const quizId = process.env.E2E_QUIZ_ID
const credentials = process.env.E2E_FREE_EMAIL && process.env.E2E_FREE_PASSWORD
test.skip(!fixturePath && !(quizId && credentials), 'Use um simulado sintético de homologação com pelo menos cinco questões.')

test('avançar e recarregar imediatamente mantém a posição mesmo se o primeiro salvamento falhar', async ({ page }) => {
  if (fixturePath) {
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: {
      user: { id: 'fixture', email: 'fixture@example.com', name: 'Pessoa de teste', isAdmin: false },
    } }))
  } else {
    await page.goto('/sign-in')
    await page.getByLabel('E-mail').fill(process.env.E2E_FREE_EMAIL!)
    await page.getByLabel('Senha').fill(process.env.E2E_FREE_PASSWORD!)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.waitForURL(/\/dashboard/)
  }
  const path = fixturePath ?? '/dashboard/simulado/' + quizId
  let secondQuestionWrites = 0
  let serverIndex = 0
  await page.route('**/api/tentativa**', async (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { progress: {
        currentIndex: serverIndex, selectedAnswers: { 1: 'A) Resposta de teste' }, respostas: { 1: 'A) Resposta de teste' },
        evaluations: { 1: { correct: true, correctAnswer: 'A) Resposta de teste', justification: 'Justificativa de teste' } },
        elapsedSeconds: 10, markedQuestions: [],
      } } })
    }
    const payload = route.request().postDataJSON()
    if (payload.currentIndex === 1 && ++secondQuestionWrites === 1) return route.fulfill({ status: 503, json: {} })
    serverIndex = payload.currentIndex
    return route.fulfill({ json: { success: true, isFinal: false } })
  })

  await page.goto(path)
  await expect(page.getByText('Questão 1 de', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Próxima questão' }).click()
  await page.reload()
  await expect(page.getByText('Questão 2 de', { exact: false })).toBeVisible()
  const retry = page.getByRole('button', { name: 'Salvar novamente' })
  const saved = page.getByRole('status').filter({ hasText: 'Progresso salvo' })
  await expect(retry.or(saved)).toBeVisible()
  if (await retry.isVisible()) await retry.click()
  await expect(page.getByRole('status').filter({ hasText: 'Progresso salvo' })).toBeVisible()
  expect(serverIndex).toBe(1)
  await page.reload()
  await expect(page.getByText('Questão 2 de', { exact: false })).toBeVisible()
})
