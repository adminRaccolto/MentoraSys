ALTER TABLE "arato_titulos_financeiros"
    ADD COLUMN "stripe_fatura_id" TEXT,
    ADD COLUMN "stripe_solicitado_em" TIMESTAMP(3),
    ADD COLUMN "stripe_envio_solicitado_em" TIMESTAMP(3),
    ADD COLUMN "stripe_enviado_em" TIMESTAMP(3),
    ADD COLUMN "stripe_link" TEXT,
    ADD COLUMN "stripe_status" TEXT;
CREATE UNIQUE INDEX "arato_titulos_financeiros_stripe_fatura_id_key"
    ON "arato_titulos_financeiros" ("stripe_fatura_id");

ALTER TABLE "arato_contratos" ADD COLUMN "stripe_cliente_id" TEXT;
