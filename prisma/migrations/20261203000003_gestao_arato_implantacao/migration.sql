CREATE TABLE "arato_implantacoes" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "conta_arato_id" TEXT NOT NULL,
    "conta_nome" TEXT NOT NULL,
    "etapas" JSONB NOT NULL,
    "observacoes" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "arato_implantacoes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "arato_implantacoes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "arato_implantacoes_empresa_id_conta_arato_id_key" ON "arato_implantacoes"("empresa_id", "conta_arato_id");
CREATE INDEX "arato_implantacoes_empresa_id_atualizado_em_idx" ON "arato_implantacoes"("empresa_id", "atualizado_em");

ALTER TABLE "arato_implantacoes" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "arato_implantacoes" FROM anon, authenticated;
