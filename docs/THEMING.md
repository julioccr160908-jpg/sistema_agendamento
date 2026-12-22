# Sistema de Temas e Identidade Visual (`THEMING.md`)

## 1. Como funciona o sistema

O sistema utiliza **Design Tokens semânticos** mapeados para **CSS Variables** (`--color-*`) aplicadas no elemento `<html>` durante o SSR (`app/layout.tsx`) e atualizadas em tempo real no cliente pelo `ThemeProvider`.

- **Persistência:** As configurações ficam na tabela `settings` do projeto Supabase de cada cliente (`primary_color`, `secondary_color`, `theme_mode`, `logo_url`).
- **Segurança:** Todas as cores passam por `sanitizeHexColor()` (aceita apenas `#RGB` e `#RRGGBB`), bloqueando CSS malicioso.
- **SSR sem FOUC:** `RootLayout` injeta `style={themeToCssVariables(initialTheme)}` no `<html>` antes da hidratação.

## 2. Como adicionar novos tokens

1. Adicione o token na interface `DesignTokens` em `apps/studio-sandbox/src/lib/theme.ts`.
2. Defina seu valor em `buildDesignTokens(theme)`.
3. Adicione o valor padrão correspondente em `:root` dentro de `apps/studio-sandbox/src/app/globals.css`.

## 3. Como um cliente altera suas cores

1. Acesse `/painel/configuracoes` e selecione a aba **Identidade Visual**.
2. Escolha a **Cor primária**, **Cor secundária** e o **Modo do tema** (`light` ou `dark`).
3. Confira a prévia em tempo real (incluindo o `SlotGrid`) e eventuais avisos de contraste WCAG AA.
4. Clique em **Salvar Identidade Visual** (ou **Restaurar tema padrão** para voltar ao original).

## 4. Como criar temas predefinidos

Crie um objeto `Partial<SiteSettings>` com `primaryColor`, `secondaryColor` e `themeMode` e passe para `resolveThemeConfig(preset)`.

## 5. Como os componentes consomem as variáveis

Componentes no `@agendamento/booking-core/ui` (como `SlotGrid`) e no app consomem `var(--color-primary, #171717)`, `var(--color-background)`, `var(--color-surface)`, etc., mantendo fallbacks seguros.

## 6. Como testar o sistema

Execute a suíte de testes unitários e validação de tipos:

```bash
npm run typecheck
npm test
```

Os testes específicos de tema estão em `apps/studio-sandbox/src/lib/__tests__/theme.test.ts`.
