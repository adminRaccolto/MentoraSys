import { listarPrevisoesGeradas, parametrosLucroPresumido } from "@/actions/impostos";
import ImpostosClient from "./impostos-client";

export default async function ImpostosPage() {
  const [previsoes, parametros] = await Promise.all([listarPrevisoesGeradas(), parametrosLucroPresumido()]);

  return (
    <ImpostosClient
      parametros={parametros}
      previsoes={previsoes.map((p) => ({
        id: p.id,
        descricao: p.descricao,
        valor: Number(p.valor),
        data_vencimento: p.data_vencimento,
        status: p.status,
        observacoes: p.observacoes,
      }))}
    />
  );
}
