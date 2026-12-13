import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __typcorePrisma?: PrismaClient;
};

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export const prisma: PrismaClient =
  globalForPrisma.__typcorePrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

globalForPrisma.__typcorePrisma = prisma;
