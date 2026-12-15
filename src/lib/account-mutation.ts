import 'server-only'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

// The same PostgreSQL transaction serves both account deletion paths and
// admin role/status updates. A serialization loser retries from a new request.
export function withAccountMutation<T>(mutate: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(mutate, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
}

export function isAccountMutationConflict(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034'
}

export function removeOwnedVectors(tx: Prisma.TransactionClient, userId: string) {
  return tx.$executeRaw`DELETE FROM public.simulado_documents WHERE user_id = ${userId}`
}
