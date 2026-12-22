# Adequação Técnica à LGPD e Auditoria Administrativa

> **Aviso:** A implementação técnica abaixo **não declara conformidade jurídica completa com a LGPD**. A conformidade depende também de definições jurídicas, contratuais e operacionais de cada empresa controladora.

---

## 1. Medidas Técnicas Implementadas

- **Auditoria administrativa (`public.audit_log`):**
  - Tabela protegida por RLS (sem policies públicas; acesso restrito a `service_role`).
  - Trigger `audit_log_immutable` (`0003_audit_and_lgpd.sql`) impede `UPDATE` e `DELETE` (append-only).
  - `recordAuditLog()` identifica o responsável pelo `user.id` autenticado e remove chaves sensíveis (`password`, `token`, `secret`, `key`, `customerEmail`, `customerPhone`, `customerName`) do `payload`.
- **Exportação de dados do titular:**
  - `exportCustomerDataAction(email)` exige autenticação administrativa (`requireAdminUser()`), valida o e-mail com Zod, consulta apenas a instalação atual e registra `export_pii` no `audit_log`.
- **Anonimização de dados do titular:**
  - `anonymizeCustomerDataAction(email)` substitui `customer_name` por `'Titular Anonimizado'`, limpa `customer_email`, `customer_phone` e `notes`, registra `anonymized_at` e grava `anonymize_pii` no `audit_log` sem armazenar os dados removidos.
  - Preserva o registro do agendamento para integridade da agenda e histórico operacional.

---

## 2. Políticas que Ainda Precisam de Definição

- **Prazo de retenção:** Definir por quanto tempo agendamentos concluídos/cancelados e registros de `audit_log` devem ser mantidos antes de anonimização ou expurgo automático.
- **Rotina de expurgo/backups:** Definir política de retenção e descarte de backups no Supabase.

---

## 3. Obrigações Jurídicas e Operacionais (Fora do Escopo Técnico)

- Definição de **Controlador** vs. **Operador** em contrato com cada cliente.
- Indicação de **Encarregado (DPO)** e canal oficial de atendimento ao titular.
- Publicação de **Política de Privacidade** e **Termos de Uso** específicos de cada empresa.
- Definição da **base legal** aplicável (ex.: execução de contrato, obrigação legal/fiscal).

---

## 4. Estratégia de Consistência (Operação vs. Auditoria)

- As mutações administrativas usam PostgREST/Supabase JS (`service_role`), onde cada chamada é uma transação própria.
- Para evitar retornar falso erro quando a operação principal já foi persistida — e sem ocultar falhas de auditoria —, `painel/actions.ts` utiliza `recordAuditSafely()`, que registra `[AUDIT_FAILURE]` estruturado em `console.error` caso o `insert` em `audit_log` falhe.
- **Limitação conhecida:** Atomicidade ACID estrita entre mutação e `audit_log` exige encapsular cada mutação em uma função RPC PostgreSQL dedicada, caso a operação exija rollback automático em falha de auditoria.
