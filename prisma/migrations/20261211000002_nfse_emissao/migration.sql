ALTER TABLE "perfis_tributarios" ADD COLUMN IF NOT EXISTS "ret_pis" DECIMAL(5,2);
ALTER TABLE "perfis_tributarios" ADD COLUMN IF NOT EXISTS "ret_cofins" DECIMAL(5,2);
ALTER TABLE "config_fiscal" ADD COLUMN IF NOT EXISTS "convenio_ativo" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "clientes" ADD COLUMN IF NOT EXISTS "municipio_ibge" TEXT;
