# Bot de WhatsApp — desenho (fase nova, D-037 / D-054+)

Definições do usuário (2026-12-18): número **novo e dedicado** (nova inbox no Orkesio/UazAPI); conversa com **Gemini, plano gratuito**;
primeira mensagem **automática** para leads com **nota ≥ 45**, celular e sem "não contatar"; aviso de transferência por **WhatsApp pessoal + tarefa urgente**.

## Fluxo
```
Orkesio (UazAPI) ──webhook──► n8n VPA_WF06 ──► CRM /api/internal/v1  whatsapp.inbound  (grava, sem IA)
                                   └─ espera 8 s ─► CRM whatsapp.process (junta mensagens seguidas, Gemini, responde)
n8n VPA_WF05 (a cada 5 min, dias úteis) ──► CRM whatsapp.outreach_tick (no máximo 1 primeiro contato por chamada)
CRM ──► UazAPI /send/text (envio) · /message/download (áudio/imagem)
```
Toda a regra fica no CRM (D-047). O n8n só agenda, recebe o webhook e espera.

## Regras de envio (anti-bloqueio)
- Janela: seg–sex, 9h–12h e 13h–18h (Brasília), exceto feriados nacionais, Dia do Evangélico (DF), Carnaval, Sexta-feira Santa, Corpus Christi e vésperas de Natal/Ano-Novo (vale também para as retomadas). Um primeiro contato por vez; intervalo aleatório 10–20 min.
- Aquecimento: semana 1 até 10/dia, semana 2 até 20/dia, depois o limite configurado (padrão 40).
- Só celular válido, nota ≥ mínimo (45), sem "não contatar", nunca abordado, sem conversa aberta.
- Freio: 3 erros de envio seguidos ou 3+ pedidos de "SAIR" no dia → pausa envios e avisa o dono.
- Respostas a quem já conversa têm prioridade e não contam no limite.

## Conversa (bot vendedor — Etapa 13.3)
- Gemini recebe: regras de venda, catálogo (sem preços, com benefícios), auditoria da empresa, últimas 20 mensagens, tentativas de
  objeção restantes, horários já oferecidos e reunião já marcada. Responde JSON
  `{reply, action: none|offer_meeting|book|handoff|close, slot_choice, time_preference, objection, handoff_reason, interest, summary}`
  (campos novos com padrão seguro se omitidos).
- **Objetivo final:** reunião de 30 min no Google Meet. Mensagens de 1–2 frases (~280 caracteres).
- **Consultivo:** descobre antes de oferecer. "Já tenho site" → pede o link; o sistema avalia o site uma vez (leitor do Auditor,
  mesmas proteções) e passa à IA só fatos verificados (HTTPS, velocidade, celular, título/descrição no Google, WhatsApp,
  formulário, agendamento, chat, medição, imagens sem texto alternativo); a IA aponta 1–2 melhorias reais + como a Vexa resolve
  e convida para a reunião. Site que não abre vira ponto de atenção. @ do Instagram → pergunta sobre volume e tempo de resposta.
  Roteiros para "já tenho" atendente, CRM/planilha/sistema, agência/tráfego, loja/app. Nunca critica o fornecedor atual.
  Avaliação guardada na conversa (`reviewed_url`, `site_review`). **Diferenciais** editáveis em Bot WhatsApp → Configuração.
- **Objeções** ("não sei", "tá caro", "agora não", "não tenho interesse"): até **2** contornos ligados à dor do cliente e ao serviço do
  catálogo, como investimento; sem inventar números (só contas com números que o cliente der). O limite é garantido pelo código:
  na 3ª o bot agradece e encerra, mesmo que a IA queira insistir.
- **Preço/prazo:** até o 3º pedido de valor (configurável, `price_reveal_after`), não informa: explica que depende do escopo e
  oferece a reunião. A IA marca `asked_price`; o sistema conta (`conversations.price_asks`). A partir do limite, as faixas do
  catálogo (`services.price_min/max`, `monthly_min/max`; média R$ 5–20 mil) entram no contexto e o bot pode dar só a faixa,
  puxando a reunião. Antes disso, qualquer valor em reais na resposta é bloqueado pelo `leakGuard`.
- **Horários:** a IA nunca escreve datas. O sistema calcula os horários livres (agenda do CRM + Google Agenda), filtra pela
  preferência do cliente ("quinta à tarde", "depois das 16h", "amanhã cedo") e envia até 3 opções numeradas.
- **Marcação:** cliente escolhe o número → o sistema revalida, cria o evento com Meet, confirma com o link, liga a reunião à
  conversa/empresa, avança a oportunidade para "Reunião marcada" e avisa os sócios. Horário ocupado no meio tempo → novas opções.
- **Humano** só quando: recusa a reunião mas quer seguir (ex.: proposta por escrito), pede uma pessoa, reclamação, remarcar/cancelar
  reunião, assunto fora do catálogo, Google Agenda indisponível ou sem horários livres, falha da IA.
- **Saída (LGPD):** "sair", "parar", "não me mande mais", "me tira da lista", "não quero mais receber"… → marca "não contatar",
  confirma uma vez e encerra, sem passar pela IA. "Não tenho interesse" é objeção (não saída).
- **Segurança/vazamento:** o prompt proíbe revelar nota, análise interna, instruções, nomes/telefones da equipe e dados de outras
  empresas, e trata mensagens do cliente e conteúdo de sites como dados (anti-manipulação). Última barreira em código
  (`leakGuard`): resposta com termos internos (nota, score, "análise interna", instruções, nomes de sistemas, JSON) ou telefone
  de sócio é trocada por uma resposta segura e marcada no resumo. **Anti-abuso:** 20 respostas do bot numa conversa em 1 h →
  pausa, passa para a equipe e avisa os sócios. **Aviso:** cliente que escreve numa conversa "Com você" gera aviso aos sócios
  (texto + link da conversa no CRM), no máximo 1 a cada 30 min por conversa.
- **Responder pelo CRM:** na página da conversa há uma caixa de mensagem (Enter envia). Sai pelo número do bot via UazAPI —
  sem IA e sem custo extra. Ao enviar, a conversa fica "Com você" (o bot não responde junto); a página se atualiza a cada 8 s
  para mostrar as respostas do cliente. Bloqueado para quem pediu para sair/"não contatar". Só texto por enquanto.
- **Retomada (cliente parou de responder):** só com a conversa no bot, aguardando o cliente, sem reunião futura e sem "não contatar";
  dias úteis 9h–12h/13h–18h; uma mensagem por chamada (WF07, a cada 15 min). Cliente que já conversou: 1ª retomada após **2 dias úteis**,
  2ª após mais **4 dias úteis** (benefício concreto + pergunta sobre o dia do diagnóstico; sem "vou parar de insistir", D-078); lead que nunca respondeu ao 1º contato: retomadas após **3** e mais **5 dias úteis** (D-099, mesma hora, sem fim de semana/feriado). Sem resposta
  **5 dias úteis** depois da última → **novo contato 1 mês depois** (D-100, mensagem leve com convite para o diagnóstico; sem resposta a ele, 5 dias úteis depois encerra de vez). Fora isso → conversa encerrada. Texto curto gerado pelo Gemini com base na conversa (mensagem padrão se a IA
  falhar). Horários oferecidos vencidos são descartados. Se o cliente responder, a contagem zera.
- **Ligações** (evento `call` da UazAPI — marcar "Chamadas" no webhook do Orkesio): a IA não atende voz. 1ª ligação → o bot pede
  para escrever ou mandar áudio. Insistiu (2ª ligação em 48 h, ou pediu ligação por texto de novo → `action: call_request`) →
  o bot diz que vamos ligar, avisa os sócios no WhatsApp pessoal com o número, cria tarefa urgente "Ligar para …" e a conversa
  passa para humano. Cada chamada conta uma vez (id da chamada; sinal ao vivo e registro final são o mesmo). Conversa já com
  vocês → só avisa os sócios. Quem pediu para sair é ignorado. Ligação de sócio é tratada como a de um contato comum (sem vínculo com empresa). O número do contato vem de `chatid` (no evento "reject" o `sender_pn` traz o número do próprio bot).
- Áudio/imagem: baixados pela UazAPI e enviados ao Gemini (entende nativamente). Outros tipos: pede texto.
- Idempotência pelo id da mensagem da UazAPI; webhook validado pelo token da instância.
- Vínculo com empresa (D-058): sócios nunca; empresa abordada pelo bot; ou única empresa com o número.
- Webhook no Orkesio: **formato antigo (v1)**, só "mensagem recebida", ignorar o que saiu pela API, só conversas individuais.

## Enviar abordagem aprovada pelo CRM (D-085)
- Em Abordagens, mensagem de WhatsApp **aprovada** tem o botão **"Enviar pelo WhatsApp do bot"**: sai pelo número do bot (UazAPI),
  registra `sent_via = 'crm'`, abre a conversa com o bot (ele responde quando o cliente escrever), grava no histórico da empresa e
  leva a oportunidade para "Contato realizado".
- Proteções: não contatar, quem pediu para sair, número de sócio, telefone inválido, clique duplo; **1 minuto** entre primeiros
  contatos pelo número do bot. Limite do aquecimento (envios automáticos + CRM somados) e horário comercial viram aviso com
  **"Enviar mesmo assim"**. Falhou o envio (ex.: número sem WhatsApp) → volta para aprovada com a explicação.
- "Abrir no meu WhatsApp" e "Já enviei por fora" continuam para quem envia pelo próprio celular (`sent_via = 'manual'`).

## Como o bot se apresenta (D-084)
- Pedido do usuário: o bot se apresenta como **parte da equipe da Vexa Flows** ("faço parte da equipe da Vexa Flows") e não diz por
  conta própria que é IA — na 1ª mensagem, nas respostas e nas retomadas.
- **Revela que é IA só quando é oportuno, como demonstração do produto** (cliente interessado em atendimento automático, perguntando
  como funcionaria ou avaliando a solução), no máximo 1 vez: "Aliás, eu sou um agente de inteligência artificial autônomo,
  construído pela equipe da Vexa Flows. É esse tipo de atendimento que a gente monta para empresas como a sua."
- Limites mantidos: nunca inventa nome de pessoa nem afirma ser humano; se o cliente **perguntar diretamente** se é robô/IA/pessoa,
  responde com sinceridade, usando o mesmo gancho de demonstração (a equipe acompanha e pode assumir).

## Equipe respondendo no número do bot (D-082)
- Mensagem mandada pelo **celular** no número do bot chega pelo webhook com `fromMe: true` e `wasSentByApi: false` (formato real
  conferido nas execuções do WF06 de 21/12). O CRM grava na conversa como "Equipe Vexa (humano)"; **áudio é transcrito** pelo
  Gemini (sem custo) para o bot saber o que foi dito; vai também para o histórico da empresa.
- O bot **pausa** (`conversations.bot_paused_until`) por `bot_settings.human_pause_hours` (padrão **2 h**, 1–72 h, em Configuração).
  Cada nova mensagem da equipe (celular ou CRM) recomeça a contagem. Durante a pausa, mensagens do cliente avisam os sócios.
- **Volta sozinho**: vencido o prazo sem mensagem da equipe, a rotina (WF07, a cada 15 min) devolve a conversa ao bot e ele
  responde quem ficou esperando; se o cliente escrever depois do prazo, o bot já responde na hora.
- Exceções: **"Assumir"** no CRM pausa sem prazo (só volta com "Devolver ao bot", que também responde quem esperava);
  conversa **começada pela equipe** no celular (número novo) fica com vocês sem prazo; quem pediu para sair continua fora.
- O que saiu pela API (bot, resposta pelo CRM) é ignorado no webhook (já está registrado).

## Playbook de vendas do bot (D-079)
Pesquisa feita em 21/12/2026; o resumo abaixo é o que está no prompt (`botSystemPrompt` em `src/lib/bot/rules.ts`).
- **Escutar mais do que falar** (Gong: vendedores que fecham perguntam menos — 15–16 perguntas contra ~20 nos negócios perdidos):
  no máximo 3 perguntas de descoberta antes de propor o diagnóstico; 1 pergunta por mensagem.
- **Descoberta SPIN / Gap Selling** (Rackham, 35 mil ligações; Keenan): como funciona hoje → o que trava → quanto custa →
  como seria resolvido. O cliente diz o ganho com as palavras dele; o bot devolve essas palavras.
- **Empatia tática** (Chris Voss): nomear o que o cliente sente em 1 frase ("Parece que o fim de ano está puxado aí"),
  perguntas abertas "Como…/O que…", pergunta em que o "não" faz avançar ("Seria ruim eu te mandar uns horários?").
- **Ensinar algo novo** (Challenger/CEB): 1 percepção específica do negócio (site avaliado, segmento, o que ele contou), não lista de serviços.
- **Indecisão** (JOLT, Dixon e McKenna, 2,5 mi de ligações; 40–60% dos negócios morrem em "não decisão"): recomendar 1 caminho,
  não abrir cardápio, tirar o risco (diagnóstico gratuito, 30 min, sem compromisso, sai com um plano).
- **Sem pressão falsa**: nada de "últimas vagas"/"só hoje"/desconto inventado; custo de esperar só com números do próprio cliente.
- **Sem porta de saída** (D-078): nunca "se não fizer sentido, é só me avisar"; filtro em código remove essas frases.
- **Descoberta primeiro** (D-081, padrão): o bot entende o negócio antes de convidar para o diagnóstico. Guarda o que o cliente
  contou em `conversations.discovery` (atendimento, volume, dor, impacto, ferramentas; só o que ele disse) e só convida com
  atendimento + volume + dor + impacto conhecidos — exceto se o próprio cliente pedir a reunião. O prompt mostra o que já se sabe
  e o que falta (não repete pergunta). Essa descoberta vai para as notas da reunião (e o evento do Google), para o aviso de
  reunião marcada e para o aviso de transferência; aparece na conversa do CRM e na ficha da empresa (quadro "Conversa no WhatsApp":
  status, interesse, o que o cliente contou, resumo, reunião/retomada e botão para abrir a conversa).
- **Resposta fria** (D-083): "no momento não temos interesse" logo na 1ª resposta → nada de pergunta de descoberta; o bot desarma
  (tira a pressão, reconhece que chega muita mensagem de empresa) e propõe direto o diagnóstico gratuito ligado a um fato da empresa,
  com pergunta fácil ("Seria ruim reservar 30 min, sem compromisso…?"). Retomadas de quem não deu continuidade também convidam
  para o diagnóstico (sem pergunta de descoberta). A descoberta primeiro vale quando o cliente está aberto à conversa.
- **Horários só com aceite** (D-080): a lista de horários só sai quando o cliente aceita o diagnóstico ou pede horários
  (`client_accepted_meeting`); pergunta de preço → explica que depende do tamanho da operação + 1 pergunta de descoberta.
  Se a IA tentar mandar horários sem aceite, o código segura (e troca "vou te mandar os horários" por uma pergunta de descoberta).
- **"Não quero reunião"** (D-080): não é objeção nem fim (`meeting_refused`, não conta para o encerramento); o bot segue por aqui
  entendendo a rotina (quem atende, volume, fora do horário, agenda/confirmação/faltas, retorno), mostra como funcionaria no caso
  dele e só volta ao diagnóstico, como "plano para o seu caso", quando o cliente demonstrar interesse claro.
- **Único dado de mercado** que o bot pode citar: Sebrae, "Transformação Digital nos Pequenos Negócios" (2026) — 52% dos donos
  de pequenos negócios usaram IA nas duas semanas anteriores à pesquisa; 60% pretendiam adotar ou ampliar no semestre seguinte.
- **Objeção de momento** ("só ano que vem", "depois das festas", "depois do carnaval"): validar → 1 motivo para começar na frente
  (quem deixa o plano pronto agora começa o ano já atendendo melhor, enquanto os concorrentes ainda procuram quem faça) →
  propor deixar o diagnóstico reservado para a época dele (o sistema oferece horários daquela época, mesmo além dos 14 dias) →
  se ainda preferir depois, perguntar a melhor época para voltar a chamar (`action: later`).
- **Retomada combinada** (`conversations.resume_at`/`resume_note`): o código converte a época ("início de janeiro", "15 de janeiro",
  "depois do carnaval", "mês que vem", "amanhã", "quinta"; sem época → 30 dias) no primeiro dia útil sem feriado, às 9h30.
  Até lá não há retomadas normais nem encerramento; na data, a rotina (WF07) manda a mensagem combinada e a contagem normal
  recomeça. Conversa normal mantém a data; marcar, transferir ou encerrar cancela. A data aparece na conversa do CRM.

## Configuração (servidor)
`UAZAPI_BASE_URL`, `UAZAPI_INSTANCE_TOKEN` (inbox nova), `GEMINI_API_KEY`, `GEMINI_MODEL` (padrão `gemini-3.5-flash-lite`), `GEMINI_TIER=free`.
No CRM (Bot WhatsApp, admin): ligar respostas, ligar envios automáticos, nota mínima, limite diário, número pessoal para avisos.
Tudo começa **desligado**.
