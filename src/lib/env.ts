// Variáveis públicas (seguras para o navegador). Segredos NUNCA vão aqui.
// Referências literais a process.env.NEXT_PUBLIC_* são exigidas pelo Next para inlining no cliente.

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Variável de ambiente ausente: ${name}. Crie o arquivo .env.local na pasta do projeto (mesma pasta do package.json) com base no .env.example e reinicie o servidor.`,
    );
  }
  return value;
}

export const publicEnv = {
  supabaseUrl: required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabasePublishableKey: required(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  ),
};
