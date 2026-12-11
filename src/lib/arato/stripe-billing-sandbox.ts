import "server-only";
import Stripe from "stripe";
import { z } from "zod";
import { mapaPrecosStripeArato } from "./catalogo-stripe";

export function stripeBillingSandboxArato() {
  const chave = process.env.ARATO_STRIPE_TEST_KEY?.trim();
  const segredo = process.env.ARATO_STRIPE_BILLING_SANDBOX_WEBHOOK_SECRET?.trim();
  const email = z.email().safeParse(process.env.ARATO_STRIPE_TEST_EMAIL?.trim());
  const conta = process.env.ARATO_STRIPE_BILLING_SANDBOX_ACCOUNT?.trim();
  const configuracao = process.env.ARATO_STRIPE_BILLING_SANDBOX_CARD_CONFIGURATION?.trim();
  if (!chave || !/^(rk|sk)_test_/.test(chave) || !segredo?.startsWith("whsec_") ||
    !email.success || !conta?.startsWith("acct_")) return null;
  try {
    const mapa = mapaPrecosStripeArato.parse(JSON.parse(process.env.ARATO_STRIPE_BILLING_SANDBOX_PRICES ?? "{}"));
    if (!Object.keys(mapa).length) return null;
    return { stripe: new Stripe(chave, { maxNetworkRetries: 1, timeout: 7000 }), segredo, email: email.data, conta, mapa, configuracao };
  } catch {
    return null;
  }
}

export const referenciaBillingSandboxArato = "arato-billing-sandbox";
