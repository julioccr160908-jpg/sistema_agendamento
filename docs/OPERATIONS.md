# Operação, Monitoramento e Recuperação (`OPERATIONS.md`)

## Monitoramento

- **Saúde da aplicação:** Endpoint `GET /api/health` retorna `200` (`status: ok`) ou `503` (`status: degraded`) se variáveis essenciais estiverem ausentes.
- **Erros e Auditoria:** Logs estruturados (`[AUDIT_FAILURE]`, `[LOGO_UPLOAD_FAILURE]`) no runtime e trilha imutável na tabela `audit_log`.

## Recuperação de Instalação

1. **Rollback de código:** Reverter para o deploy anterior na Vercel/provedor.
2. **Rollback de banco:** Restaurar snapshot/PITR no projeto Supabase do cliente (cada cliente é isolado, evitando impacto cruzado).
3. **Validação pós-recuperação:** Testar `/api/health`, `/agendar` e login em `/painel`.
