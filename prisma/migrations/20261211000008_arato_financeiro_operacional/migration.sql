-- AlterTable
ALTER TABLE "arato_titulos_financeiros" ADD COLUMN     "baixa_usuario_id" TEXT,
ADD COLUMN     "conta_financeira_id" TEXT,
ADD COLUMN     "data_compra" DATE,
ADD COLUMN     "fatura_cartao_id" TEXT,
ADD COLUMN     "forma_baixa" TEXT,
ADD COLUMN     "forma_pagamento" TEXT,
ADD COLUMN     "fornecedor_id" TEXT,
ADD COLUMN     "parcela_numero" INTEGER,
ADD COLUMN     "parcelamento_id" TEXT,
ADD COLUMN     "parcelas_total" INTEGER;

-- CreateTable
CREATE TABLE "arato_fornecedores" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "documento" TEXT,
    "email" TEXT,
    "telefone" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "arato_fornecedores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "arato_contas_financeiras" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "banco" TEXT,
    "agencia" TEXT,
    "numero" TEXT,
    "saldo_inicial" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "arato_contas_financeiras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "arato_cartoes" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "quatro_digitos" TEXT,
    "dia_fechamento" INTEGER NOT NULL,
    "dia_vencimento" INTEGER NOT NULL,
    "conta_financeira_id" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "arato_cartoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "arato_faturas_cartao" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "cartao_id" TEXT NOT NULL,
    "competencia" TEXT NOT NULL,
    "fechamento" DATE NOT NULL,
    "vencimento" DATE NOT NULL,
    "titulo_id" TEXT,

    CONSTRAINT "arato_faturas_cartao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "arato_fornecedores_empresa_id_id_key" ON "arato_fornecedores"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "arato_contas_financeiras_empresa_id_id_key" ON "arato_contas_financeiras"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "arato_cartoes_empresa_id_id_key" ON "arato_cartoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "arato_faturas_cartao_empresa_id_id_key" ON "arato_faturas_cartao"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "arato_fatura_cartao_competencia" ON "arato_faturas_cartao"("empresa_id", "cartao_id", "competencia");

-- CreateIndex
CREATE UNIQUE INDEX "arato_faturas_cartao_empresa_id_titulo_id_key" ON "arato_faturas_cartao"("empresa_id", "titulo_id");

-- CreateIndex
CREATE INDEX "arato_compras_fatura_idx" ON "arato_titulos_financeiros"("empresa_id", "fatura_cartao_id");

-- CreateIndex
CREATE UNIQUE INDEX "arato_titulos_financeiros_empresa_id_id_key" ON "arato_titulos_financeiros"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "arato_parcelas_chave" ON "arato_titulos_financeiros"("empresa_id", "parcelamento_id", "parcela_numero");

-- AddForeignKey
ALTER TABLE "arato_titulos_financeiros" ADD CONSTRAINT "arato_titulos_financeiros_empresa_id_fornecedor_id_fkey" FOREIGN KEY ("empresa_id", "fornecedor_id") REFERENCES "arato_fornecedores"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arato_titulos_financeiros" ADD CONSTRAINT "arato_titulos_financeiros_empresa_id_conta_financeira_id_fkey" FOREIGN KEY ("empresa_id", "conta_financeira_id") REFERENCES "arato_contas_financeiras"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arato_titulos_financeiros" ADD CONSTRAINT "arato_titulos_financeiros_empresa_id_fatura_cartao_id_fkey" FOREIGN KEY ("empresa_id", "fatura_cartao_id") REFERENCES "arato_faturas_cartao"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arato_fornecedores" ADD CONSTRAINT "arato_fornecedores_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arato_contas_financeiras" ADD CONSTRAINT "arato_contas_financeiras_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arato_cartoes" ADD CONSTRAINT "arato_cartoes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arato_cartoes" ADD CONSTRAINT "arato_cartoes_empresa_id_conta_financeira_id_fkey" FOREIGN KEY ("empresa_id", "conta_financeira_id") REFERENCES "arato_contas_financeiras"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arato_faturas_cartao" ADD CONSTRAINT "arato_faturas_cartao_empresa_id_cartao_id_fkey" FOREIGN KEY ("empresa_id", "cartao_id") REFERENCES "arato_cartoes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arato_faturas_cartao" ADD CONSTRAINT "arato_faturas_cartao_empresa_id_titulo_id_fkey" FOREIGN KEY ("empresa_id", "titulo_id") REFERENCES "arato_titulos_financeiros"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "arato_cartoes"
  ADD CONSTRAINT "arato_cartao_dias_validos" CHECK ("dia_fechamento" BETWEEN 1 AND 31 AND "dia_vencimento" BETWEEN 1 AND 31);

ALTER TABLE "arato_fornecedores" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "arato_contas_financeiras" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "arato_cartoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "arato_faturas_cartao" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "arato_fornecedores", "arato_contas_financeiras", "arato_cartoes", "arato_faturas_cartao" FROM anon, authenticated;
