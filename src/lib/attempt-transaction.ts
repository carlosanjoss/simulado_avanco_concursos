import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

/** Serialize reads and writes of an attempt; Prisma reports write conflicts as P2034. */
export async function withAttemptTransaction<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let retry = 0; ; retry++) {
    try {
      return await prisma.$transaction(operation, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    } catch (error) {
      if (retry >= 2 || !error || typeof error !== 'object' || !('code' in error) || error.code !== 'P2034') throw error
    }
  }
}
