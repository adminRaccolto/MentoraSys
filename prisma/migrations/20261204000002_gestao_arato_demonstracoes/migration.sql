BEGIN;

CREATE TYPE "AratoModalidadeDemonstracao" AS ENUM ('IA', 'HUMANA');

CREATE TABLE "arato_demonstracoes" (
    "empresa_id" TEXT NOT NULL,
    "oportunidade_id" TEXT NOT NULL,
    "contato_em" TIMESTAMP(3),
    "inicio" TIMESTAMP(3),
    "modalidade" "AratoModalidadeDemonstracao",
    "duracao_minutos" INTEGER,
    "implantador" TEXT,
    "telefone_implantador" TEXT,
    "link_reuniao" TEXT,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "arato_demonstracoes_pkey" PRIMARY KEY ("empresa_id", "oportunidade_id"),
    CONSTRAINT "arato_demonstracoes_empresa_id_oportunidade_id_fkey"
        FOREIGN KEY ("empresa_id", "oportunidade_id") REFERENCES "arato_oportunidades"("empresa_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "arato_demonstracoes_agenda_completa" CHECK (
        ("inicio" IS NULL AND "modalidade" IS NULL AND "duracao_minutos" IS NULL)
        OR ("inicio" IS NOT NULL AND "modalidade" IS NOT NULL AND "duracao_minutos" IS NOT NULL AND "duracao_minutos" BETWEEN 15 AND 120)
    ),
    CONSTRAINT "arato_demonstracoes_implantador" CHECK (
        ("modalidade" IS NOT DISTINCT FROM 'HUMANA' AND "implantador" IS NOT NULL)
        OR ("modalidade" IS DISTINCT FROM 'HUMANA' AND "implantador" IS NULL AND "telefone_implantador" IS NULL AND "link_reuniao" IS NULL)
    )
);

CREATE INDEX "arato_demonstracoes_empresa_id_inicio_idx" ON "arato_demonstracoes"("empresa_id", "inicio");

CREATE TABLE "arato_videos_demonstracao" (
    "empresa_id" TEXT NOT NULL,
    "topico" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "arato_videos_demonstracao_pkey" PRIMARY KEY ("empresa_id", "topico"),
    CONSTRAINT "arato_videos_demonstracao_empresa_id_fkey"
        FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "arato_demonstracoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "arato_videos_demonstracao" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "arato_demonstracoes", "arato_videos_demonstracao" FROM anon, authenticated;

COMMIT;
