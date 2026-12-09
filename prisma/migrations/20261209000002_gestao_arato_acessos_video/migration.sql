CREATE TABLE "arato_acessos_video" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "empresa_id" TEXT NOT NULL,
    "oportunidade_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "segundos" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
    "ultimo_acesso" TIMESTAMP(3),
    CONSTRAINT "arato_acessos_video_lead_fkey"
        FOREIGN KEY ("empresa_id", "oportunidade_id") REFERENCES "arato_oportunidades"("empresa_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "arato_acessos_video_empresa_id_oportunidade_id_email_key"
    ON "arato_acessos_video"("empresa_id", "oportunidade_id", "email");
ALTER TABLE "arato_acessos_video" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "arato_acessos_video" FROM anon, authenticated;
