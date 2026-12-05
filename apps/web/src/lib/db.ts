import { Prisma, PrismaClient } from '@prisma/client';

// Reuse one client across hot reloads (dev) and warm serverless invocations (prod).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    // Neon can take a few seconds to wake from suspend; default 5s is too tight.
    transactionOptions: { maxWait: 10_000, timeout: 20_000 },
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

/** Connection/pool/timeout failures that are safe to retry (Neon cold start, transient network). */
export function isTransientDbError(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    return ['P1001', 'P1002', 'P1008', 'P1017', 'P2024', 'P2028'].includes(e.code);
  }
  if (e instanceof Prisma.PrismaClientInitializationError) return true;
  if (e instanceof Prisma.PrismaClientUnknownRequestError) {
    return /connection|timeout|closed|reset/i.test(e.message);
  }
  return false;
}

/**
 * Retry a short DB operation when the failure is a transient connection/timeout error.
 * Transactions are atomic, so retrying the whole callback is safe.
 */
export async function withDbRetry<T>(fn: () => Promise<T>, attempts = 4): Promise<T> {
  // Backoff long enough to cover a Neon auto-suspend wake-up (~1–4 s), which is the
  // usual cause of a one-off P1001/P2028 on the first request after a quiet period.
  const delays = [500, 1_200, 2_500, 4_000];
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (!isTransientDbError(e) || i === attempts - 1) throw e;
      await new Promise((resolve) => setTimeout(resolve, delays[Math.min(i, delays.length - 1)]));
    }
  }
  throw last;
}
