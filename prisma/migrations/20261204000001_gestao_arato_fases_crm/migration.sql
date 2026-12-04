BEGIN;

CREATE TYPE "AratoFaseCrm" AS ENUM ('LEAD_RECEBIDO', 'DEMONSTRACAO', 'PROPOSTA', 'CONTRATO', 'KICK_OFF', 'IMPLANTACAO');
CREATE TYPE "AratoOrigemCrm" AS ENUM ('SITE', 'INSTAGRAM', 'TIKTOK');

ALTER TABLE "arato_oportunidades"
    ADD COLUMN "fase" "AratoFaseCrm" NOT NULL DEFAULT 'LEAD_RECEBIDO',
    ADD COLUMN "origem" "AratoOrigemCrm" NOT NULL DEFAULT 'SITE';

UPDATE "arato_oportunidades" o SET "fase" = 'PROPOSTA'
WHERE EXISTS (
    SELECT 1 FROM "arato_propostas" p
    WHERE p.empresa_id = o.empresa_id AND p.oportunidade_id = o.id
);

UPDATE "arato_oportunidades" o SET "fase" = 'CONTRATO'
WHERE EXISTS (
    SELECT 1 FROM "arato_propostas" p
    JOIN "arato_contratos" c ON c.empresa_id = p.empresa_id AND c.proposta_id = p.id
    WHERE p.empresa_id = o.empresa_id AND p.oportunidade_id = o.id
      AND (c.assinado_em IS NOT NULL OR (c.assinatura_externa_id IS NOT NULL AND NOT c.assinatura_sandbox))
);

UPDATE "arato_oportunidades" o SET "fase" = 'IMPLANTACAO'
WHERE EXISTS (
    SELECT 1 FROM "arato_implantacoes" i
    WHERE i.empresa_id = o.empresa_id AND (
        i.conta_arato_id = o.conta_arato_id OR EXISTS (
            SELECT 1 FROM "arato_propostas" p
            JOIN "arato_contratos" c ON c.empresa_id = p.empresa_id AND c.proposta_id = p.id
            WHERE p.empresa_id = o.empresa_id AND p.oportunidade_id = o.id
              AND c.conta_arato_id = i.conta_arato_id
        )
    )
);

CREATE INDEX "arato_oportunidades_empresa_id_fase_criado_em_idx"
    ON "arato_oportunidades"("empresa_id", "fase", "criado_em");

COMMIT;
