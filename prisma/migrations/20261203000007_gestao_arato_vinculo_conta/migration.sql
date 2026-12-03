BEGIN;

ALTER TABLE "arato_contratos"
    ADD COLUMN "conta_arato_id" TEXT,
    ADD COLUMN "conta_vinculada_em" TIMESTAMP(3),
    ADD COLUMN "conta_vinculada_por" TEXT,
    ADD CONSTRAINT "arato_contratos_vinculo_conta_completo_chk" CHECK (
        ("conta_arato_id" IS NULL AND "conta_vinculada_em" IS NULL AND "conta_vinculada_por" IS NULL)
        OR ("conta_arato_id" IS NOT NULL AND "conta_vinculada_em" IS NOT NULL
            AND "conta_vinculada_por" IS NOT NULL AND "assinado_em" IS NOT NULL)
    );

CREATE INDEX "arato_contratos_empresa_id_conta_arato_id_idx"
    ON "arato_contratos"("empresa_id", "conta_arato_id");

COMMIT;
