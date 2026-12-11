CREATE TABLE "arato_faturas_stripe_teste" (
    "titulo_id" TEXT NOT NULL PRIMARY KEY REFERENCES "arato_titulos_financeiros"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "fatura_id" TEXT UNIQUE,
    "link" TEXT,
    "status" TEXT,
    "solicitado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "arato_faturas_stripe_teste" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "arato_faturas_stripe_teste" FROM anon, authenticated;
