/**
 * Dias sem envio automático e sem reunião oferecida pelo bot (Brasil + DF). Puro, sem dependências.
 * Uma data aberta manualmente na Agenda ("horários por data") vale mais que esta lista.
 */
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
export function easterSunday(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Dias sem envio automático: feriados nacionais, Dia do Evangélico (DF), Carnaval, Sexta-feira Santa,
 * Corpus Christi e as vésperas de Natal e Ano-Novo (pouca gente atende).
 */
export function noSendDays(year: number): Set<string> {
  const fixed = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "11-30", "12-24", "12-25", "12-31"];
  const easter = easterSunday(year).getTime();
  const shift = (days: number) => iso(new Date(easter + days * 86_400_000));
  return new Set([...fixed.map((md) => `${year}-${md}`), shift(-48), shift(-47), shift(-2), shift(60)]);
}

const FIXED_LABEL: Record<string, string> = {
  "01-01": "Confraternização Universal", "04-21": "Tiradentes", "05-01": "Dia do Trabalho", "09-07": "Independência",
  "10-12": "Nossa Senhora Aparecida", "11-02": "Finados", "11-15": "Proclamação da República", "11-20": "Consciência Negra",
  "11-30": "Dia do Evangélico (DF)", "12-24": "Véspera de Natal", "12-25": "Natal", "12-31": "Véspera de Ano-Novo",
};
/** Nome do feriado/dia sem envio (para explicar na tela e no assistente), ou null. */
export function noSendLabel(date: string): string | null {
  if (!isNoSendDay(date)) return null;
  const fixed = FIXED_LABEL[date.slice(5)];
  if (fixed) return fixed;
  const easter = easterSunday(Number(date.slice(0, 4))).getTime();
  const diff = Math.round((Date.parse(`${date}T00:00:00Z`) - easter) / 86_400_000);
  return ({ [-48]: "Carnaval (segunda)", [-47]: "Carnaval (terça)", [-2]: "Sexta-feira Santa", [60]: "Corpus Christi" } as Record<number, string>)[diff] ?? "Feriado";
}

export function isNoSendDay(date: string): boolean {
  return noSendDays(Number(date.slice(0, 4))).has(date);
}
