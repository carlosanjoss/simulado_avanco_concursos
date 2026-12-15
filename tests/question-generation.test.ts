import { describe, expect, it } from 'vitest'
import {
  buildQuestionFingerprint,
  findDuplicateQuestionIds,
  generateQuestionSet,
  pickQuestionRepairGrounding,
  getQuestionGroundingIssues,
  getQuestionQualityIssues,
  mapWithConcurrency,
  normalizeQuestionSourceCitation,
} from '@/lib/question-generation'
import type { Question } from '@/types/quiz'
import { quizSchema } from '@/lib/validations/quiz'

function question(id: number, enunciado: string): Question {
  return {
    id,
    tipo: 'multipla_escolha',
    tema: 'Tema de teste',
    enunciado,
    opcoes: ['A) Um', 'B) Dois', 'C) Três', 'D) Quatro'],
    resposta_correta: 'A',
    justificativa: 'Justificativa suficientemente detalhada.',
    dificuldade: 'Médio',
  }
}

describe('question generation controls', () => {
  it('identifies the later duplicated question', () => {
    const questions = [
      question(1, 'Qual é o principal fundamento constitucional descrito no documento para a administração pública?'),
      question(2, 'Segundo o texto, qual tecnologia processa os vetores semânticos localmente?'),
      question(3, 'Qual é o principal fundamento constitucional descrito no documento para a administração pública brasileira?'),
    ]
    expect(findDuplicateQuestionIds(questions)).toEqual([3])
  })

  it('detects paraphrased duplicates locally without an AI request', () => {
    const questions = [
      question(1, 'Em que situação a administração pública deve aplicar o princípio da legalidade ao editar um ato administrativo?'),
      question(2, 'Ao editar um ato administrativo, em qual situação a administração pública aplica o princípio da legalidade?'),
      question(3, 'Qual é o prazo de vigência contratual previsto para a hipótese excepcional descrita no material?'),
    ]
    expect(findDuplicateQuestionIds(questions)).toEqual([2])
    expect(buildQuestionFingerprint(questions[0].enunciado)).toContain('administracao')
  })

  it('checks page citations and lexical support using only retrieved sources', () => {
    const grounded = question(1, 'Qual princípio limita a atuação da administração pública?')
    grounded.opcoes[0] = 'A) O princípio da legalidade limita a atuação administrativa.'
    grounded.justificativa = 'A alternativa A está correta porque a legalidade limita a atuação administrativa. B, C e D contrariam a regra. Página 12.'
    grounded.sources = [{ chunkId: 'chunk-1', pageNumber: 12, excerpt: 'O princípio da legalidade limita a atuação da administração pública.', similarity: 0.91 }]
    expect(getQuestionGroundingIssues(grounded)).toEqual([])

    grounded.justificativa = 'A resposta decorre de regra completamente externa e sem apoio no trecho. Página 99.'
    expect(getQuestionGroundingIssues(grounded)).toContain('página citada não pertence às fontes recuperadas')
  })

  it('replaces an AI-invented page with the page from the retrieved source', () => {
    const generated = question(1, 'Qual princípio limita a atuação da administração pública?')
    generated.opcoes[0] = 'A) O princípio da legalidade limita a atuação administrativa.'
    generated.justificativa = 'A alternativa A está correta porque a legalidade limita a atuação administrativa. As demais contrariam a regra. Página 99.'
    generated.sources = [{
      chunkId: 'chunk-8',
      pageNumber: 8,
      excerpt: 'O princípio da legalidade limita a atuação da administração pública.',
      similarity: 0.94,
    }]

    const normalized = normalizeQuestionSourceCitation(generated)

    expect(normalized.justificativa).not.toContain('Página 99')
    expect(normalized.justificativa).toContain('Página 8.')
    expect(normalized.justificativa.length).toBeLessThanOrEqual(1000)
    expect(getQuestionGroundingIssues(normalized)).toEqual([])
  })

  it('only displays relevant excerpts and preserves a valid specific page', () => {
    const generated = question(1, 'Como aplicar dois percentuais em sequência?')
    generated.opcoes[0] = 'A) O segundo percentual incide sobre o valor atualizado.'
    generated.justificativa = 'A segunda taxa é aplicada ao valor atualizado (Página 1).'
    generated.sources = [
      { chunkId: 'fraction', pageNumber: 4, excerpt: 'Frações equivalentes têm numerador e denominador proporcionais.', similarity: 0.99 },
      { chunkId: 'percent', pageNumber: 1, excerpt: 'Em percentuais sucessivos, o segundo percentual incide sobre o valor atualizado.', similarity: 0.7 },
    ]
    const normalized = normalizeQuestionSourceCitation(generated)
    expect(normalized.sources?.map(({ chunkId }) => chunkId)).toEqual(['percent'])
    expect(normalized.justificativa).toBe('A segunda taxa é aplicada ao valor atualizado. Página 1.')
    expect(getQuestionGroundingIssues(normalized)).toEqual([])
  })

  it('does not turn unrelated retrieved pages into citations', () => {
    const generated = question(1, 'Como ocorre uma fotossíntese?')
    generated.opcoes[0] = 'A) Cloroplastos capturam luz solar.'
    generated.justificativa = 'A fotossíntese depende da clorofila (Página 4).'
    generated.sources = [{ chunkId: 'fraction', pageNumber: 4, excerpt: 'Frações equivalentes têm numerador e denominador proporcionais.', similarity: 0.99 }]
    const normalized = normalizeQuestionSourceCitation(generated)
    expect(normalized.justificativa).toBe('A fotossíntese depende da clorofila.')
    expect(getQuestionGroundingIssues(normalized)).toEqual(['justificativa sem trecho de apoio'])
  })


  it.each([600, 601, 1750])('saves a source of %i characters without losing evidence near the end', (length) => {
    const generated = question(1, 'Como são aplicadas taxas de juros sucessivas?')
    const evidence = 'A segunda taxa de juros incide sobre o saldo atualizado.'
    const prefix = 'Introdução sem vínculo. '.repeat(100)
    const excerpt = prefix.slice(0, length - evidence.length - 1) + ' ' + evidence
    generated.opcoes[0] = 'A) Saldo atualizado'
    generated.justificativa = 'O saldo atualizado recebe a segunda taxa de juros. Página 8.'
    const source = { chunkId: 'late-evidence', pageNumber: 8, excerpt, similarity: 0.91 }
    generated.sources = [source]

    const result = normalizeQuestionSourceCitation(generated)
    const citation = result.sources?.[0]
    expect(citation).toMatchObject({ chunkId: source.chunkId, pageNumber: 8, similarity: 0.91 })
    expect(citation?.excerpt).toContain(evidence)
    expect(citation?.excerpt.length).toBeLessThanOrEqual(600)
    expect(excerpt).toContain(citation!.excerpt)
    if (length === 600) expect(citation?.excerpt).toBe(excerpt)
    expect(source.excerpt).toBe(excerpt)
    expect(getQuestionGroundingIssues(result)).toEqual([])
    const quiz = { titulo: 'Simulado de teste', total_questoes: 5, questoes: Array.from({ length: 5 }, (_, index) => ({ ...result, id: index + 1 })) }
    expect(quizSchema.safeParse(quiz).success).toBe(true)
  })

  it('does not cite words from disconnected passages on the same page', () => {
    const generated = question(1, 'Qual processo ocorre nos cloroplastos?')
    generated.opcoes[0] = 'A) Cloroplastos realizam fotossíntese'
    generated.justificativa = 'Cloroplastos fazem fotossíntese. Página 4.'
    generated.sources = [{
      chunkId: 'distant', pageNumber: 4, similarity: 0.93,
      excerpt: 'Cloroplastos. ' + 'Divisória irrelevante. '.repeat(32) + 'Fotossíntese.',
    }]
    const result = normalizeQuestionSourceCitation(generated)
    expect(result.justificativa).not.toContain('Página 4')
    expect(getQuestionGroundingIssues(result)).toEqual(['justificativa sem trecho de apoio'])
  })


  it('never exceeds the configured worker concurrency', async () => {
    let active = 0
    let maximum = 0
    const processed: number[] = []
    await mapWithConcurrency([1, 2, 3, 4, 5, 6], 2, async (item) => {
      active += 1
      maximum = Math.max(maximum, active)
      await new Promise((resolve) => setTimeout(resolve, 5))
      processed.push(item)
      active -= 1
    })
    expect(maximum).toBe(2)
    expect(processed.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('rejects duplicated alternatives', () => {
    const invalid = question(1, 'Qual é o resultado do cálculo apresentado?')
    invalid.opcoes = ['A) 10', 'B) 10', 'C) 12', 'D) 14']
    invalid.justificativa = 'A resposta decorre do conteúdo apresentado.'
    expect(getQuestionQualityIssues(invalid)).toEqual(['alternativas duplicadas'])
  })
})


describe('isolated recovery of questions', () => {
  it('keeps good batch items and retries only wrong or missing IDs after a temporary failure', async () => {
    const questions = [
      question(1, 'Como funciona a descrição das imagens no leitor de tela?'),
      question(2, 'Qual controle permite navegar pelo teclado sem tocar no mouse?'),
      question(3, 'Quando o contraste de uma interface prejudica a percepção visual?'),
      question(4, 'Qual é a utilidade dos cabeçalhos semânticos em uma tabela?'),
      question(5, 'Que vantagem os formulários oferecem ao identificar campos obrigatórios?'),
    ]
    const calls: Array<[number, number, number]> = []
    const progress: number[] = []
    const result = await generateQuestionSet({
      count: 5, batchSize: 5, deadline: Infinity,
      validate: item => ({ question: item }),
      generate: async ({ startId, count, attempt, rejected, accepted }) => {
        calls.push([startId, count, attempt])
        if (attempt === 1) return [questions[0], { ...questions[0], id: 2 }, questions[2], questions[4]]
        if (startId === 2) {
          expect(rejected).toEqual([questions[0].enunciado])
          expect(accepted.map(q => q.id)).toEqual(expect.arrayContaining([1, 3, 5]))
          if (attempt === 2) throw new Error('falha temporária')
        }
        return [questions[startId - 1]]
      },
      onProgress: ({ completed }) => { progress.push(completed) },
    })
    expect(calls).toEqual([[1, 5, 1], [2, 1, 2], [4, 1, 2], [2, 1, 3]])
    expect(result.questions).toEqual(questions)
    expect(result.missing).toEqual([])
    expect(progress).toEqual([...progress].sort((a, b) => a - b))
  })

  it('does not replace a previously accepted duplicate match even when the rejected ID is lower', async () => {
    const earlier = question(1, 'Como funciona a descrição das imagens no leitor de tela?')
    const later = question(2, 'Qual controle permite navegar pelo teclado sem tocar no mouse?')
    const result = await generateQuestionSet({
      count: 2, batchSize: 2, deadline: Infinity, maxRepairAttempts: 2,
      validate: item => ({ question: item }),
      generate: async ({ attempt }) => attempt === 1 ? [later]
        : attempt === 2 ? [{ ...later, id: 1 }] : [earlier],
    })
    expect(result.questions).toEqual([earlier, later])
  })

  it('does not start a new batch or retry past the deadline', async () => {
    let now = 0
    let calls = 0
    const result = await generateQuestionSet({
      count: 10, batchSize: 5, deadline: 10, now: () => now,
      validate: item => ({ question: item }),
      generate: async () => {
        calls++
        now = 10
        return []
      },
    })
    expect(calls).toBe(1)
    expect(result.missing).toHaveLength(10)
    expect(result.failureReasons.get(10)).toContain('GENERATION_DEADLINE_EXCEEDED')
  })

  it('rotates the preferred source and task on a replacement', () => {
    const sources = [3, 3, 4].map((pageNumber, index) => ({
      chunkId: String(index + 1), pageNumber, similarity: 0.8,
      excerpt: 'Trecho com conteúdo suficiente para formular uma questão inédita e verificável.',
    }))
    const window = { from: 3, to: 3 }
    const first = pickQuestionRepairGrounding(sources, window, 2, 1)
    const second = pickQuestionRepairGrounding(sources, window, 2, 2)
    expect(first.anchor?.chunkId).toBe('2')
    expect(second.anchor?.chunkId).toBe('1')
    expect(first.angle).not.toBe(second.angle)
  })
})
