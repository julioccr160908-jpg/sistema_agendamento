# Checklist de produção — Fase 7

## Segurança

- [ ] `SUPABASE_SERVICE_ROLE_KEY` configurada apenas como variável server-side.
- [ ] Nenhuma variável `NEXT_PUBLIC_*` contém segredo.
- [ ] RLS habilitada após todas as migrations.
- [ ] Usuário administrador criado no Supabase Auth.
- [ ] Políticas anon testadas: catálogo funciona; bookings/time-offs não são legíveis.
- [ ] Domínio HTTPS ativo e headers de segurança configurados na hospedagem.
- [ ] Aviso de privacidade/LGPD e política de retenção revisados com o cliente.

## Funcionalidade

- [ ] Serviço, profissional, expediente, feriado e ausência configurados.
- [ ] `/agendar` funciona em celular e desktop.
- [ ] Reserva aparece no painel.
- [ ] Confirmação e cancelamento funcionam.
- [ ] Dois envios simultâneos do mesmo horário resultam em apenas uma reserva.
- [ ] Fuso horário e horário de verão validados para a cidade do cliente.

## Operação

- [ ] Backup do Supabase confirmado antes da publicação.
- [ ] Projeto Vercel e projeto Supabase registrados em `docs/CLIENTES.md`.
- [ ] Alertas de erro/log configurados sem PII.
- [ ] Procedimento de rollback testado.
- [ ] Versão do Core e migration mínima registradas.
