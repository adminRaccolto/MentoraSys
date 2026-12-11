import "server-only";
import Stripe from "stripe";

export function stripeTesteArato() {
  const chave = process.env.ARATO_STRIPE_TEST_KEY?.trim();
  const segredo = process.env.ARATO_STRIPE_TEST_WEBHOOK_SECRET?.trim();
  const email = process.env.ARATO_STRIPE_TEST_EMAIL?.trim();
  if (!chave || !/^(rk|sk)_test_/.test(chave) || !segredo?.startsWith("whsec_") || !email) return null;
  return { stripe: new Stripe(chave, { maxNetworkRetries: 1, timeout: 10000 }), segredo, email };
}
