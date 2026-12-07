#!/usr/bin/env bash
# Redeploy do PIAA em produção (VPS). Uso: sudo bash deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

git pull --ff-only
docker compose -p piaa up -d
npm ci
npm --workspace server run prisma:generate
npm run build
npm --workspace server run prisma:deploy
systemctl restart piaa-api
sleep 3
curl -fsS http://127.0.0.1:3333/api/health && echo " — deploy concluído."
