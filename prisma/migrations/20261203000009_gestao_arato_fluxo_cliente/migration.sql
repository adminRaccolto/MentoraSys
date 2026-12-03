BEGIN;

ALTER TABLE "arato_propostas"
  ADD COLUMN "publicada_em" TIMESTAMP(3),
  ADD COLUMN "publicacao_nonce" TEXT,
  ADD COLUMN "publica_ate" TIMESTAMP(3),
  ADD COLUMN "email_publicacao" TEXT,
  ADD COLUMN "convite_enviado_em" TIMESTAMP(3);

ALTER TABLE "arato_contratos"
  ADD COLUMN "cliente_nome" TEXT,
  ADD COLUMN "cliente_email" TEXT,
  ADD COLUMN "cliente_documento" TEXT,
  ADD COLUMN "fazenda_nome" TEXT,
  ADD COLUMN "assinatura_externa_id" TEXT,
  ADD COLUMN "assinatura_solicitada_em" TIMESTAMP(3),
  ADD COLUMN "assinatura_sandbox" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "assinatura_teste_concluida_em" TIMESTAMP(3),
  ADD COLUMN "arquivo_assinado_url" TEXT,
  ADD COLUMN "provisionamento_solicitado_em" TIMESTAMP(3),
  ADD COLUMN "acesso_confirmado_em" TIMESTAMP(3),
  ADD COLUMN "acesso_substituido_em" TIMESTAMP(3),
  ADD COLUMN "cobranca_recorrente" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "primeira_competencia" TEXT,
  ADD COLUMN "dia_vencimento" INTEGER,
  ADD COLUMN "bpo_nome" TEXT,
  ADD COLUMN "bpo_percentual" DECIMAL(5,2),
  ADD COLUMN "acesso_automatico" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "acesso_bloqueado_em" TIMESTAMP(3),
  ADD COLUMN "acesso_bloqueio_cobranca" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "arato_titulos_financeiros"
  ADD COLUMN "asaas_pagamento_id" TEXT,
  ADD COLUMN "asaas_link" TEXT,
  ADD COLUMN "asaas_solicitado_em" TIMESTAMP(3),
  ADD COLUMN "aviso_cobranca_em" TIMESTAMP(3),
  ADD COLUMN "asaas_recebimento_confirmado" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "repasse_origem_id" TEXT;

CREATE UNIQUE INDEX "arato_contratos_assinatura_externa_id_key" ON "arato_contratos"("assinatura_externa_id");
CREATE UNIQUE INDEX "arato_titulos_financeiros_repasse_origem_id_key" ON "arato_titulos_financeiros"("repasse_origem_id");
CREATE UNIQUE INDEX "arato_titulos_financeiros_asaas_pagamento_id_key" ON "arato_titulos_financeiros"("asaas_pagamento_id");

COMMIT;
