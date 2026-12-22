# Instalação de Novo Cliente (`INSTALLATION.md`)

## Passo a Passo

1. **Criar projeto Supabase** dedicado ao cliente e desativar *public signups* em Authentication → Providers.
2. **Aplicar migrations** em ordem (`0001` até `0007`) via `supabase db push` ou SQL Editor:
   - `0001_initial_schema.sql`
   - `0002_booking_overlap_any_professional.sql`
   - `0003_audit_and_lgpd.sql`
   - `0004_site_appearance_and_maps.sql`
   - `0005_theme_mode.sql`
   - `0006_site_assets.sql`
   - `0007_rls_admin_role.sql`
3. **Criar primeiro administrador** no Supabase Auth com `app_metadata: { "role": "admin" }`.
4. **Configurar `.env.local`** a partir de `.env.example` e validar com `node scripts/provision-check.mjs`.
5. **Personalizar identidade visual** em `/painel/configuracoes` → **Identidade Visual**.
