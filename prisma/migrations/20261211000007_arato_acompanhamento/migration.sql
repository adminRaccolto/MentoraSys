ALTER TABLE "arato_oportunidades"
    ADD COLUMN "responsavel_id" TEXT,
    ADD COLUMN "proxima_acao" TEXT,
    ADD COLUMN "proxima_acao_em" DATE,
    ADD COLUMN "notas_comerciais" TEXT,
    ADD COLUMN "acompanhamento_em" TIMESTAMP(3),
    ADD CONSTRAINT "arato_oportunidades_responsavel_id_fkey"
        FOREIGN KEY ("responsavel_id") REFERENCES "usuarios" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "arato_oportunidades_empresa_id_responsavel_id_idx"
    ON "arato_oportunidades" ("empresa_id", "responsavel_id");
CREATE INDEX "arato_oportunidades_empresa_id_proxima_acao_em_idx"
    ON "arato_oportunidades" ("empresa_id", "proxima_acao_em");
