# Deploy (`DEPLOYMENT.md`)

## Estratégia Recomendada

- **1 projeto Vercel (ou Node) + 1 projeto Supabase por cliente.**
- Isolamento total de credenciais e dados (sem banco compartilhado).

## Checklist de Deploy

1. Configurar variáveis de ambiente no provedor:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (somente servidor)
   - `ADMIN_EMAILS` (opcional, fallback de autorização)
2. Validar pré-requisitos: `node scripts/provision-check.mjs`.
3. Build: `npm run build -w @agendamento/studio-sandbox`.
4. Verificar `/api/health` após o deploy (`200 OK`).
