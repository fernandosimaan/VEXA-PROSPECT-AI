-- Aviso aos sócios quando o cliente escreve numa conversa "Com você" (no máximo 1 a cada 30 min por conversa).
alter table public.conversations add column last_human_alert_at timestamptz;
