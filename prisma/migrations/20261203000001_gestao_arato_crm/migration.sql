CREATE TYPE "AratoInteresse" AS ENUM ('TESTE', 'DEMONSTRACAO');

CREATE TABLE "arato_oportunidades" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "interesse" "AratoInteresse" NOT NULL,
    "conta_arato_id" TEXT,
    "nome" TEXT NOT NULL,
    "fazenda" TEXT,
    "email" TEXT,
    "telefone" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "arato_oportunidades_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "arato_oportunidades_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "arato_oportunidades_empresa_id_interesse_criado_em_idx"
    ON "arato_oportunidades"("empresa_id", "interesse", "criado_em");

-- A aplicação verifica o membro ativo antes de abrir o CRM. O Supabase do
-- navegador não recebe acesso direto a esta tabela.
ALTER TABLE "arato_oportunidades" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "arato_oportunidades" FROM anon, authenticated;
