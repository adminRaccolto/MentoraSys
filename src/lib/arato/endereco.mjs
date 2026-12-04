const PADRAO = "https://web.arato.agr.br/api/gestao/v1/";

/** @param {string | undefined} [valor] */
export function baseApiGestaoArato(valor) {
  let base;
  try { base = new URL(valor?.trim() || PADRAO); }
  catch { return null; }
  if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) return null;
  if (base.pathname === "/") base.pathname = "/api/gestao/v1/";
  else if (!base.pathname.endsWith("/")) base.pathname += "/";
  return base;
}
