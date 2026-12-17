#!/usr/bin/env bash
# Mostra como o n8n está publicado (rede e resolvedor de certificado do Traefik). Não imprime segredos.
set -u
echo "== Containers"; docker ps --format '{{.Names}}\t{{.Image}}\t{{.Ports}}'
echo; echo "== Redes"; docker network ls --format '{{.Name}}' | grep -v -E '^(bridge|host|none)$'
for c in $(docker ps --format '{{.Names}}'); do
  img=$(docker inspect -f '{{.Config.Image}}' "$c")
  case "$img" in *traefik*)
    echo; echo "== Traefik ($c): argumentos"; docker inspect -f '{{range .Args}}{{println .}}{{end}}' "$c" | grep -E 'entrypoints|certificatesresolvers|providers' ;;
  esac
  docker inspect -f '{{range $k,$v := .Config.Labels}}{{println $k "=" $v}}{{end}}' "$c" \
    | grep -E 'traefik\.(docker\.network|http\.routers\.[^.]+\.(rule|entrypoints|tls\.certresolver))' \
    | sed "s/^/[$c] /"
  echo "[$c] redes: $(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$c")"
done
echo; echo "== Memória"; free -h | head -2
echo "== Disco"; df -h / | tail -1
