ALTER TABLE "arato_contratos"
    ADD COLUMN "stripe_checkout_teste_id" TEXT,
    ADD COLUMN "stripe_checkout_teste_em" TIMESTAMP(3),
    ADD COLUMN "stripe_assinatura_teste_id" TEXT,
    ADD COLUMN "stripe_assinatura_teste_status" TEXT;

CREATE UNIQUE INDEX "arato_contratos_stripe_checkout_teste_id_key"
    ON "arato_contratos" ("stripe_checkout_teste_id");
CREATE UNIQUE INDEX "arato_contratos_stripe_assinatura_teste_id_key"
    ON "arato_contratos" ("stripe_assinatura_teste_id");
