CREATE UNIQUE INDEX "arato_oportunidades_empresa_id_id_key" ON "arato_oportunidades"("empresa_id", "id");

CREATE TABLE "arato_propostas" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "oportunidade_id" TEXT NOT NULL,
    "pacote_id" TEXT NOT NULL,
    "pacote_nome" TEXT NOT NULL,
    "mensalidade" DECIMAL(12,2) NOT NULL,
    "adicionais" JSONB NOT NULL,
    "total_mensal" DECIMAL(12,2) NOT NULL,
    "observacoes" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "arato_propostas_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "arato_propostas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "arato_propostas_empresa_id_oportunidade_id_fkey" FOREIGN KEY ("empresa_id", "oportunidade_id") REFERENCES "arato_oportunidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "arato_propostas_empresa_id_atualizado_em_idx" ON "arato_propostas"("empresa_id", "atualizado_em");
CREATE INDEX "arato_propostas_empresa_id_oportunidade_id_idx" ON "arato_propostas"("empresa_id", "oportunidade_id");

ALTER TABLE "arato_propostas" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "arato_propostas" FROM anon, authenticated;
