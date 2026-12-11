ALTER TABLE "notas_fiscais" ADD COLUMN IF NOT EXISTS "nfse_cancelamento_xml" TEXT;
ALTER TABLE "notas_fiscais" ADD COLUMN IF NOT EXISTS "nfse_cancelada_em" TIMESTAMP(3);
