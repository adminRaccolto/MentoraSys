BEGIN;

ALTER TABLE "arato_propostas" ADD COLUMN "aceite_registrado_em" TIMESTAMP(3);
CREATE UNIQUE INDEX "arato_propostas_empresa_id_id_key" ON "arato_propostas"("empresa_id", "id");

CREATE TABLE "arato_contratos" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "proposta_id" TEXT NOT NULL,
    "data_aceite" DATE NOT NULL,
    "referencia_aceite" TEXT NOT NULL,
    "registrado_por" TEXT NOT NULL,
    "minuta" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "arato_contratos_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "arato_contratos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "arato_contratos_empresa_id_proposta_id_fkey" FOREIGN KEY ("empresa_id", "proposta_id") REFERENCES "arato_propostas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "arato_contratos_empresa_id_proposta_id_key" ON "arato_contratos"("empresa_id","proposta_id");
CREATE INDEX "arato_contratos_empresa_id_atualizado_em_idx" ON "arato_contratos"("empresa_id","atualizado_em");

ALTER TABLE "arato_contratos" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "arato_contratos" FROM anon, authenticated;

COMMIT;
