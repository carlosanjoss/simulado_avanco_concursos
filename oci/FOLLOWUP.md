# Avaliação separada

- Durante npm prune na imagem, o npm informou quatro vulnerabilidades, três moderadas e uma alta. A exposição em runtime não foi determinada. Triar antes da publicação, revisar versões corrigidas e executar regressão em mudança própria após autorização. Nenhum npm audit fix ou upgrade de dependência foi aplicado.
- O servidor Next local no Windows emitiu aviso do Sentry sobre instrumentação de diagnostics-channel. Conferir spans em homologação. PDF.js avisou sobre standardFontDataUrl em teste unitário aprovado.
- O teste de recuperação após 503 com a fixture adicional em next dev falhou uma vez e passou em next start. Investigar separadamente a sequência de requisições em desenvolvimento. Nenhuma alteração de UI foi feita.
