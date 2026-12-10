const publicContactEmail = 'contato@avancoconcursos.com.br'

export const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || publicContactEmail
export const privacyEmail = process.env.NEXT_PUBLIC_PRIVACY_EMAIL?.trim() || supportEmail
