const dataCalendario = (hora: Date) => hora.toISOString().replace(/[-:]/g, "").replace(/[.][0-9]{3}Z$/, "Z");
const textoCalendario = (texto: string) => texto
  .replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/([;,])/g, "\\$1");

function quebrarLinha(linha: string) {
  let atual = "", tamanho = 0;
  const partes: string[] = [];
  for (const caractere of linha) {
    const bytes = Buffer.byteLength(caractere);
    if (tamanho + bytes > 75) {
      partes.push(atual);
      atual = " ";
      tamanho = 1;
    }
    atual += caractere;
    tamanho += bytes;
  }
  return [...partes, atual].join("\r\n");
}

export function conviteDemonstracao({ id, inicio, duracao, atualizado, titulo, descricao }: {
  id: string; inicio: Date; duracao: number; atualizado: Date; titulo: string; descricao: string;
}) {
  const fim = new Date(inicio.getTime() + duracao * 60_000);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Arato//Agenda de Demonstracoes//PT",
    "BEGIN:VEVENT",
    `UID:${id}@arato.agr.br`,
    `DTSTAMP:${dataCalendario(atualizado)}`,
    `DTSTART:${dataCalendario(inicio)}`,
    `DTEND:${dataCalendario(fim)}`,
    `SUMMARY:${textoCalendario(titulo)}`,
    `DESCRIPTION:${textoCalendario(descricao)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].map(quebrarLinha).join("\r\n");
}
