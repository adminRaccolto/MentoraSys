import "server-only";
import type { Prisma } from "@/lib/generated/prisma";
import { fasesAnteriores, type FaseCrmArato } from "./fases-crm";

export function avancarFaseCrm(
  tx: Prisma.TransactionClient,
  escopo: Prisma.AratoOportunidadeWhereInput & { empresa_id: string },
  fase: FaseCrmArato,
) {
  return tx.aratoOportunidade.updateMany({
    where: { ...escopo, fase: { in: fasesAnteriores(fase) } },
    data: { fase },
  });
}
