export const duracaoApresentacao = 841.434;
export const totalSegundosApresentacao = Math.ceil(duracaoApresentacao);

export function percentualApresentacao(segundos: number) {
  return Math.floor(segundos * 100 / totalSegundosApresentacao);
}
