BEGIN;

ALTER TABLE "arato_contratos"
    ADD COLUMN "assinado_em" DATE,
    ADD COLUMN "referencia_assinatura" TEXT,
    ADD COLUMN "assinatura_registrada_por" TEXT,
    ADD CONSTRAINT "arato_contratos_assinatura_completa_chk" CHECK (
        ("assinado_em" IS NULL AND "referencia_assinatura" IS NULL AND "assinatura_registrada_por" IS NULL)
        OR ("assinado_em" IS NOT NULL AND "referencia_assinatura" IS NOT NULL AND "assinatura_registrada_por" IS NOT NULL)
    );

CREATE UNIQUE INDEX "arato_contratos_empresa_id_id_key" ON "arato_contratos"("empresa_id", "id");

ALTER TABLE "arato_titulos_financeiros"
    ADD COLUMN "contrato_id" TEXT,
    ADD COLUMN "competencia" TEXT,
    ADD CONSTRAINT "arato_titulos_financeiros_empresa_id_contrato_id_fkey" FOREIGN KEY ("empresa_id", "contrato_id")
        REFERENCES "arato_contratos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "arato_titulos_financeiros_competencia_chk" CHECK (
        ("contrato_id" IS NULL AND "competencia" IS NULL)
        OR ("contrato_id" IS NOT NULL AND "competencia" IS NOT NULL AND "tipo" = 'RECEBER'
            AND "competencia" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
    );

CREATE UNIQUE INDEX "arato_mensalidades_empresa_contrato_competencia_key"
    ON "arato_titulos_financeiros"("empresa_id", "contrato_id", "competencia");

COMMIT;
