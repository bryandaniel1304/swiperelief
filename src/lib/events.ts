import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";

type Tx = PrismaClient | Prisma.TransactionClient;

export async function audit(
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown>,
  actorId?: string | null,
  tx: Tx = prisma,
) {
  await tx.auditLog.create({
    data: { action, entityType, entityId, details: JSON.stringify(details), actorId: actorId ?? null },
  });
}

export async function notify(
  userId: string,
  type: string,
  title: string,
  body: string,
  link?: string,
  tx: Tx = prisma,
) {
  await tx.notification.create({ data: { userId, type, title, body, link } });
}
