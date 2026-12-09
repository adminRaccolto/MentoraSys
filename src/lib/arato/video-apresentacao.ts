export const duracaoApresentacao = 841.434;
export const totalSegundosApresentacao = Math.ceil(duracaoApresentacao);
export const urlVideoApresentacao = "https://www.arato.agr.br/demonstracao/apresentacao-arato-v1.mp4";

export function segundosReproduzidos(intervalos: TimeRanges) {
  const segundos = new Set<number>();
  for (let i = 0; i < intervalos.length; i++) {
    const inicio = intervalos.start(i);
    const fim = intervalos.end(i);
    for (let segundo = Math.floor(inicio); segundo < Math.ceil(fim) && segundo < totalSegundosApresentacao; segundo++) {
      const centro = (segundo + Math.min(segundo + 1, duracaoApresentacao)) / 2;
      if (centro >= inicio && centro <= fim) segundos.add(segundo);
    }
  }
  return [...segundos];
}

export function percentualApresentacao(segundos: number) {
  return Math.floor(segundos * 100 / totalSegundosApresentacao);
}
