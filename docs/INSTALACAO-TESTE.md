# Fase 6 — Segunda instalação e isolamento

O sandbox é a instalação de referência. Para validar a distribuição, crie uma segunda cópia fora deste workspace com outro projeto Supabase e outro projeto Vercel.

## Procedimento

1. Copiar `apps/studio-sandbox` para um repositório de teste.
2. Remover a dependência workspace e apontar para a versão publicada do Core quando o GitHub Packages estiver habilitado.
3. Criar um segundo projeto Supabase e aplicar `0001_initial_schema.sql` e `0002_booking_overlap_any_professional.sql`.
4. Usar credenciais diferentes no `.env.local`.
5. Criar um serviço chamado `Instalação B` e outro serviço chamado `Instalação A` no sandbox.
6. Confirmar que cada app só enxerga os dados do próprio Supabase.
7. Criar uma reserva concorrente em cada instalação; ambas devem funcionar, pois os bancos são independentes.
8. Atualizar somente a instalação B para a nova versão do Core e registrar o resultado em `docs/CLIENTES.md`.

## Critério de isolamento

Não existe `tenant_id`: o isolamento é garantido por URL, chaves, autenticação, banco e deploy distintos. Nunca reutilizar `SUPABASE_SERVICE_ROLE_KEY` entre clientes.
