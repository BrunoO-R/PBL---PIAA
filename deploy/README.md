# Deploy em produção (VPS)

Domínio: https://monitoramento.cirqueira.com

## Arquitetura
- **PostgreSQL 16**: container `piaa-postgres` (`docker compose -p piaa`), exposto só em `127.0.0.1:5432`. Credenciais em `.env` da raiz (fora do git).
- **API Express**: serviço systemd `piaa-api` (`deploy/piaa-api.service`), `node dist/src/index.js` em `127.0.0.1:3333`, variáveis em `server/.env` (`NODE_ENV=production`).
- **Front-end**: build estático do Vite (`client/dist`) servido direto pelo Nginx.
- **Nginx**: `deploy/nginx-monitoramento.cirqueira.com.conf` → `/etc/nginx/sites-available/`; `/api/` vai para a API. HTTPS via certbot (renovação automática).

## Primeira instalação
```bash
cp server/.env.example server/.env   # ajuste NODE_ENV=production, JWT_SECRET forte, DATABASE_URL, CLIENT_ORIGIN
echo "POSTGRES_PASSWORD=<senha-forte>" > .env
docker compose -p piaa up -d
npm ci && npm --workspace server run prisma:generate && npm run build
npm --workspace server run prisma:deploy
ADMIN_EMAIL=admin@exemplo.com ADMIN_PASSWORD='<senha>' npm --workspace server run create-admin
cp deploy/piaa-api.service /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now piaa-api
cp deploy/nginx-monitoramento.cirqueira.com.conf /etc/nginx/sites-available/monitoramento.cirqueira.com
ln -s /etc/nginx/sites-available/monitoramento.cirqueira.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d monitoramento.cirqueira.com --redirect
```

## Atualizações
```bash
sudo bash deploy/deploy.sh
```

## Operação
- Logs da API: `journalctl -u piaa-api -f`
- Seeds (`seed`, `seed:demo`) são bloqueados em produção; use `create-admin`.
