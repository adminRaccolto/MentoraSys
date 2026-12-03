CREATE TYPE "AratoTipoTitulo" AS ENUM ('RECEBER', 'PAGAR');

CREATE TABLE "arato_titulos_financeiros" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "tipo" "AratoTipoTitulo" NOT NULL,
    "descricao" TEXT NOT NULL,
    "contraparte" TEXT NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "vencimento" DATE NOT NULL,
    "baixado_em" DATE,
    "observacoes" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "arato_titulos_financeiros_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "arato_titulos_financeiros_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "arato_titulos_financeiros_valor_positivo" CHECK ("valor" > 0)
);

CREATE INDEX "arato_titulos_financeiros_empresa_id_tipo_vencimento_idx" ON "arato_titulos_financeiros"("empresa_id", "tipo", "vencimento");

ALTER TABLE "arato_titulos_financeiros" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "arato_titulos_financeiros" FROM anon, authenticated;
