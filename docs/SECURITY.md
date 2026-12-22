# Segurança, Privacidade e Conformidade (`SECURITY.md`)

## 1. Vulnerabilidades Corrigidas (Fase 4)

1. **Autorização Administrativa (`requireAdminUser`):** Passou a exigir `app_metadata.role === 'admin'` (ou presença em `ADMIN_EMAILS` como fallback explícito). Usuários autenticados comuns são bloqueados com `UnauthorizedError`.
2. **Row Level Security (`0007_rls_admin_role.sql`):** Criada a função `public.is_admin()` e restringidas as políticas `authenticated` de `services`, `professionals`, `professional_services`, `business_hours`, `time_offs`, `holidays`, `bookings` e `settings` para exigir `role = 'admin'` no JWT.
3. **Logout (`api/auth/logout/route.ts`):** Corrigido o descarte do objeto `response`, garantindo que a remoção dos cookies de sessão seja enviada no `NextResponse.redirect`.
4. **Integridade de Agendamento (`createBooking`):** Validado o vínculo `professional_services` também no momento da criação da reserva, impedindo associação forjada entre profissional e serviço.

## 2. Riscos Restantes e Mitigações

- **Rate Limiting em memória (`InMemoryRateLimiter`):** Eficaz em *single-instance*, mas não compartilha estado entre múltiplas instâncias *serverless*. A interface `RateLimiter` permite substituição direta por Redis/Upstash sem alterar os consumidores.
- **Lógica de "Qualquer profissional" (`professionalId = null`):** O trigger `0002_booking_overlap_any_professional.sql` serializa inserções e bloqueia sobreposição global quando `professional_id IS NULL`. Recomenda-se evoluir para alocação automática de profissional livre via RPC transacional.
- **Testes de integração PostgreSQL:** Os 5 testes em `audit-lgpd.integration.test.ts` dependem de banco ativo e ficam pulados no ambiente local sem Supabase rodando.

## 3. Auditoria e LGPD

- **`audit_log` imutável:** Trigger `prevent_audit_log_mutation()` (`0003_audit_and_lgpd.sql`) impede `UPDATE` e `DELETE`.
- **Minimização de PII:** Logs de auditoria registram apenas `actor`, `action`, `entity`, `entity_id` e contadores, evitando gravar nome, telefone ou e-mail em texto claro.
- **Direitos do Titular:** `exportCustomerDataAction` e `anonymizeCustomerDataAction` permitem exportar e anonimizar registros em `bookings` preservando a integridade da agenda.

## 4. Testes Realizados e Evidências

- `apps/studio-sandbox/src/lib/__tests__/security.test.ts`: valida `sanitizeRedirectPath` (Open Redirect), bloqueio de usuário não autenticado, bloqueio de usuário autenticado sem `role: 'admin'`, permissão para `role: 'admin'` e `ADMIN_EMAILS`, e bloqueio de Server Actions antes de acessar `getAdminClient()`.
- `packages/booking-core/src/services/rate-limit.test.ts`: valida janela deslizante e bloqueio por excesso de requisições.
- `packages/booking-core/src/services/audit-lgpd.test.ts`: valida estrutura de auditoria e anonimização.

## 5. Recomendações para Produção

1. Aplicar `supabase/migrations/0007_rls_admin_role.sql` em cada projeto Supabase de cliente.
2. Desativar *public signups* no painel Auth do Supabase de cada cliente.
3. Definir `app_metadata: { "role": "admin" }` no usuário administrador (ou configurar `ADMIN_EMAILS`).
4. Nunca expor `SUPABASE_SERVICE_ROLE_KEY` no cliente (`NEXT_PUBLIC_*`).
5. Configurar provedor distribuído de `RateLimiter` (ex.: Upstash Redis) caso o deploy escale horizontalmente.


## 6. Auditoria de Dependências (`npm audit`)

Última verificação: `9 vulnerabilities (3 moderate, 2 high, 4 critical)`. **Todas** exigem atualização de *major version* (`isSemVerMajor: true`), não havendo *patches* compatíveis nas majors atuais:

| Pacote | Instalado | Correção | Tipo / Risco Real no Projeto | Decisão |
|---|---|---|---|---|
| `next` | `14.2.35` | `16.5.3` | Produção (SSR/Server Actions). Riscos de Image Optimizer mitigados com `images.unoptimized: true`. | Adiado (requer plano de migração Next 14 → 16). |
| `postcss` | nested em `next` | `16.5.3` | Build-time apenas (CSS). Sem exposição em runtime. | Adiado junto com `next`. |
| `zod` | `3.25.76` | `4.6.7` | Produção (validação de inputs). Schemas atuais têm limites de tamanho/comprimento (`max()`). | Adiado (requer migração Zod 3 → 4). |
| `vitest`, `tinypool`, `vite`, `vite-node`, `esbuild`, `@vitest/mocker` | `vitest@2.1.9` | `5.1.2` | `devDependencies` apenas (não vão para produção). | Adiado (requer migração Vitest 2 → 5). |

**Política de manutenção:** Não utilizar `npm audit fix --force`. Atualizar majors apenas em janelas dedicadas com testes de regressão completos.
