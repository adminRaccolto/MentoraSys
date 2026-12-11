CREATE TABLE IF NOT EXISTS "config_fiscal" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "inscricao_municipal" TEXT,
    "municipio_ibge" TEXT,
    "regime_tributario" TEXT NOT NULL DEFAULT 'SIMPLES_NACIONAL',
    "op_simples_nacional" TEXT NOT NULL DEFAULT '3',
    "regime_apuracao_sn" TEXT,
    "regime_especial" TEXT NOT NULL DEFAULT '0',
    "aliquota_simples" DECIMAL(5,2),
    "lp_aliq_pis" DECIMAL(5,2) NOT NULL DEFAULT 0.65,
    "lp_aliq_cofins" DECIMAL(5,2) NOT NULL DEFAULT 3.00,
    "lp_presuncao_irpj" DECIMAL(5,2) NOT NULL DEFAULT 32.00,
    "lp_presuncao_csll" DECIMAL(5,2) NOT NULL DEFAULT 32.00,
    "lp_aliq_irpj" DECIMAL(5,2) NOT NULL DEFAULT 15.00,
    "lp_aliq_irpj_adicional" DECIMAL(5,2) NOT NULL DEFAULT 10.00,
    "lp_limite_adicional_mensal" DECIMAL(12,2) NOT NULL DEFAULT 20000,
    "lp_aliq_csll" DECIMAL(5,2) NOT NULL DEFAULT 9.00,
    "ambiente" TEXT NOT NULL DEFAULT 'HOMOLOGACAO',
    "versao_leiaute" TEXT NOT NULL DEFAULT '1.01',
    "serie_dps" TEXT NOT NULL DEFAULT '1',
    "proximo_dps_homologacao" INTEGER NOT NULL DEFAULT 1,
    "proximo_dps_producao" INTEGER NOT NULL DEFAULT 1,
    "certificado_path" TEXT,
    "certificado_senha" TEXT,
    "certificado_titular" TEXT,
    "certificado_cnpj" TEXT,
    "certificado_validade" TIMESTAMP(3),
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "config_fiscal_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "config_fiscal_empresa_id_key" ON "config_fiscal"("empresa_id");
DO $$ BEGIN
  ALTER TABLE "config_fiscal" ADD CONSTRAINT "config_fiscal_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "perfis_tributarios" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "padrao" BOOLEAN NOT NULL DEFAULT false,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "codigo_trib_nacional" TEXT NOT NULL,
    "codigo_trib_municipal" TEXT,
    "codigo_nbs" TEXT,
    "descricao_servico" TEXT,
    "trib_issqn" TEXT NOT NULL DEFAULT '1',
    "aliquota_iss" DECIMAL(5,2),
    "ret_issqn" TEXT NOT NULL DEFAULT '1',
    "cst_pis_cofins" TEXT,
    "aliquota_pis" DECIMAL(5,2),
    "aliquota_cofins" DECIMAL(5,2),
    "ret_pis_cofins" TEXT,
    "ret_irrf" DECIMAL(5,2),
    "ret_csll" DECIMAL(5,2),
    "ret_inss" DECIMAL(5,2),
    "ibscbs_cst" TEXT,
    "ibscbs_class_trib" TEXT,
    "ibscbs_ind_operacao" TEXT,
    "ibscbs_ind_final" TEXT NOT NULL DEFAULT '0',
    "ibscbs_tp_oper" TEXT,
    "aliq_ref_cbs" DECIMAL(5,2),
    "aliq_ref_ibs_uf" DECIMAL(5,2),
    "aliq_ref_ibs_mun" DECIMAL(5,2),
    "p_tot_trib_fed" DECIMAL(5,2),
    "p_tot_trib_est" DECIMAL(5,2),
    "p_tot_trib_mun" DECIMAL(5,2),
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "perfis_tributarios_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "perfis_tributarios_empresa_id_idx" ON "perfis_tributarios"("empresa_id");
DO $$ BEGIN
  ALTER TABLE "perfis_tributarios" ADD CONSTRAINT "perfis_tributarios_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "notas_fiscais" ADD COLUMN IF NOT EXISTS "perfil_tributario_id" TEXT;
ALTER TABLE "notas_fiscais" ADD COLUMN IF NOT EXISTS "nfse_chave_acesso" TEXT;
ALTER TABLE "notas_fiscais" ADD COLUMN IF NOT EXISTS "nfse_ambiente" TEXT;
ALTER TABLE "notas_fiscais" ADD COLUMN IF NOT EXISTS "dps_serie" TEXT;
ALTER TABLE "notas_fiscais" ADD COLUMN IF NOT EXISTS "dps_numero" INTEGER;
ALTER TABLE "notas_fiscais" ADD COLUMN IF NOT EXISTS "nfse_xml" TEXT;
ALTER TABLE "notas_fiscais" ADD COLUMN IF NOT EXISTS "nfse_rejeicao" TEXT;
DO $$ BEGIN
  ALTER TABLE "notas_fiscais" ADD CONSTRAINT "notas_fiscais_perfil_tributario_id_fkey"
    FOREIGN KEY ("perfil_tributario_id") REFERENCES "perfis_tributarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- Aproveita inscrição municipal e código IBGE já gravados nas configurações da empresa
INSERT INTO "config_fiscal" ("id", "empresa_id", "inscricao_municipal", "municipio_ibge", "regime_tributario", "op_simples_nacional", "atualizado_em")
SELECT 'cf_' || e."id", e."id",
       NULLIF(e."configuracoes"->>'inscricao_municipal', ''),
       NULLIF(e."configuracoes"->>'municipio_ibge', ''),
       CASE WHEN e."configuracoes"->>'regime_tributario' IN ('LUCRO_PRESUMIDO', 'LUCRO_REAL', 'MEI')
            THEN e."configuracoes"->>'regime_tributario' ELSE 'SIMPLES_NACIONAL' END,
       CASE e."configuracoes"->>'regime_tributario'
            WHEN 'LUCRO_PRESUMIDO' THEN '1' WHEN 'LUCRO_REAL' THEN '1' WHEN 'MEI' THEN '2' ELSE '3' END,
       CURRENT_TIMESTAMP
FROM "empresas" e
WHERE e."configuracoes" IS NOT NULL
ON CONFLICT ("empresa_id") DO NOTHING;

-- Senha do certificado deixa de ficar em texto puro no JSON de configurações
UPDATE "empresas" SET "configuracoes" = "configuracoes" - 'senha_certificado'
WHERE "configuracoes" ? 'senha_certificado';
