BEGIN;

ALTER TABLE "arato_contratos"
    ADD COLUMN "pacote_aplicado_em" TIMESTAMP(3),
    ADD COLUMN "pacote_aplicado_por" TEXT,
    ADD CONSTRAINT "arato_contratos_aplicacao_pacote_completa_chk" CHECK (
        ("pacote_aplicado_em" IS NULL AND "pacote_aplicado_por" IS NULL)
        OR ("pacote_aplicado_em" IS NOT NULL AND "pacote_aplicado_por" IS NOT NULL AND "conta_arato_id" IS NOT NULL)
    );

COMMIT;
