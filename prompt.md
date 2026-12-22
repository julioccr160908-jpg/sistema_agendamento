# Projeto: Plataforma de Agendamento Personalizável

## 1. Seu papel

Atue como arquiteto de software sênior e desenvolvedor full-stack especializado em Next.js, TypeScript, PostgreSQL e Supabase.

Sua missão é projetar e desenvolver do zero um sistema profissional de agendamento online que será comercializado como um serviço personalizado para empresas e profissionais.

Não quero refatorar, reaproveitar ou adaptar a arquitetura de um projeto antigo. Quero começar com uma estrutura limpa, bem planejada e preparada para crescer.

Você deve tomar decisões técnicas justificadas, priorizando segurança, simplicidade de manutenção, escalabilidade e facilidade de desenvolvimento.

**Importante:** não comece criando arquivos e componentes imediatamente. Primeiro, analise os requisitos, proponha a arquitetura e apresente o plano de implementação. Depois, desenvolva em etapas.

---

## 2. Modelo de negócio

Não quero construir um SaaS tradicional com todos os clientes compartilhando a mesma aplicação e o mesmo banco de dados.

Meu modelo de negócio será:

- O cliente contrata o desenvolvimento de uma landing page personalizada.
- O sistema de agendamento é integrado à landing page.
- Cada cliente possui sua própria instalação do sistema.
- Cada cliente possui seu próprio projeto Supabase e banco de dados.
- Cada cliente possui suas próprias credenciais e usuários administrativos.
- Eu cobro uma taxa inicial pela implementação e uma mensalidade pela hospedagem, manutenção, atualizações e suporte.

O objetivo é que o cliente tenha a sensação de possuir um sistema próprio, personalizado para sua empresa.

### Arquitetura desejada

Quero trabalhar com três conceitos:

**1. Booking Core**

Um núcleo de código reutilizável que contém a lógica principal do sistema de agendamento.

Ele deve ser organizado de maneira que possa ser utilizado em diferentes projetos Next.js.

Pense nele como uma biblioteca própria, semelhante à forma como utilizamos bibliotecas como Zod, Axios ou outras dependências npm.

O Core não deve armazenar dados dos clientes e não deve depender de um banco de dados centralizado.

**2. Aplicação individual do cliente**

Cada cliente terá seu próprio projeto Next.js, que poderá conter:

- Landing page personalizada.
- Página pública de agendamento.
- Painel administrativo.
- Integração com o Booking Core.

Cada instalação deve poder ter identidade visual, domínio e conteúdo próprios.

**3. Banco de dados individual**

Cada cliente terá seu próprio projeto Supabase.

Não quero uma tabela central contendo os dados de todos os clientes.

O isolamento deve acontecer na infraestrutura, e não apenas por meio de filtros de `tenant_id`.

Cada instalação deverá possuir suas próprias configurações, credenciais, autenticação e dados.

### Atualização do sistema

Quero que o Booking Core possa evoluir sem precisar desenvolver manualmente cada instalação.

Quando eu publicar uma nova versão do Core, deve existir um processo para atualizar os projetos dos clientes.

Esse processo poderá utilizar versionamento de pacotes, GitHub Actions, CI/CD ou outra solução apropriada.

Atenção:

- Publicar uma nova versão não significa que todos os clientes serão atualizados automaticamente.
- O processo deve atualizar a dependência de cada instalação.
- Deve executar testes e build antes da publicação.
- Deve permitir identificar quais clientes já receberam a atualização.
- Deve permitir controlar atualizações e realizar rollback quando necessário.
- Alterações no banco de dados devem utilizar migrations versionadas e aplicadas individualmente em cada projeto Supabase.

Não sacrifique a estabilidade dos clientes para atualizar tudo rapidamente.

---

## 3. Tecnologias

Considere inicialmente a seguinte stack:

- Next.js com App Router.
- React.
- TypeScript.
- Supabase (PostgreSQL, Auth e APIs).
- Tailwind CSS.
- Biblioteca de componentes acessíveis, como Headless UI ou equivalente.
- Zod para validação.
- date-fns para manipulação de datas.

Você pode recomendar alterações se houver uma justificativa técnica relevante.

Priorize tecnologias consolidadas, documentação boa e facilidade de manutenção.

Evite adicionar dependências desnecessárias.

---

## 4. Estrutura da aplicação

A aplicação individual de cada cliente deve possuir duas áreas principais.

### Área pública: `/agendar`

Essa área será acessada pelos visitantes da landing page.

O fluxo esperado:

1. Visitante acessa a landing page.
2. Clica no botão "Agendar".
3. É direcionado para `/agendar`.
4. Escolhe um serviço.
5. Escolhe um profissional, quando aplicável.
6. Visualiza os horários disponíveis.
7. Seleciona uma data e um horário.
8. Informa seus dados.
9. Confirma o agendamento.
10. Recebe uma confirmação.

A experiência deve ser simples, intuitiva e responsiva.

O sistema precisa impedir conflitos de horários e reservas duplicadas, inclusive quando duas pessoas tentarem reservar o mesmo horário simultaneamente.

### Área administrativa: `/painel`

O cliente deverá acessar o painel por meio de login.

O painel precisa permitir que ele administre completamente seu negócio, sem depender de mim para alterações rotineiras.

Funcionalidades necessárias:

**Dashboard**
- Resumo dos agendamentos.
- Agendamentos do dia.
- Próximos atendimentos.
- Indicadores básicos.
- Atalhos para ações frequentes.

**Agendamentos**
- Visualizar agendamentos.
- Consultar detalhes.
- Confirmar e cancelar.
- Alterar horários.
- Identificar status.
- Consultar histórico.

**Serviços**
- Criar serviços.
- Editar serviços.
- Excluir serviços.
- Definir duração.
- Definir preço.
- Definir descrição.
- Definir disponibilidade.

**Equipe**
- Cadastrar profissionais.
- Editar profissionais.
- Definir serviços atendidos por cada profissional.
- Configurar horários individuais.
- Ativar ou desativar profissionais.

**Disponibilidade**
- Definir horários de funcionamento.
- Configurar dias da semana.
- Configurar intervalos e pausas.
- Cadastrar feriados.
- Cadastrar férias e períodos de ausência.
- Bloquear datas e horários específicos.
- Configurar antecedência mínima e máxima para agendamentos.

**Configurações**
- Nome da empresa.
- Identidade visual.
- Informações de contato.
- Configurações de agendamento.
- Preferências de funcionamento.

O painel deve ser simples o suficiente para uma pessoa sem conhecimentos técnicos administrar.

---

## 5. Requisitos de segurança

Segurança é uma prioridade.

Mesmo com bancos de dados individuais, não considere a arquitetura automaticamente segura.

Implemente:

- Autenticação segura.
- Autorização no servidor.
- Validação de dados com Zod.
- Proteção de rotas administrativas.
- RLS no Supabase quando aplicável.
- Separação entre chaves públicas e chaves secretas.
- Nunca expor `service_role` no navegador.
- Proteção contra SQL Injection.
- Proteção contra XSS.
- Proteção contra CSRF quando aplicável.
- Rate limiting nos endpoints sensíveis.
- Validação de disponibilidade no servidor.
- Prevenção de reservas simultâneas conflitantes.
- Tratamento adequado de erros.
- Logs sem exposição de informações sensíveis.

O sistema nunca deve confiar apenas nas validações realizadas pelo frontend.

---

## 6. Arquitetura do Booking Core

Quero que essa parte receba atenção especial.

O Core deverá concentrar as funcionalidades reutilizáveis, evitando duplicação de código entre clientes.

Considere separar:

- Regras de negócio.
- Serviços de agendamento.
- Cálculo de disponibilidade.
- Validações.
- Integração com Supabase.
- Componentes visuais reutilizáveis.
- Tipos e contratos.
- Utilitários.

A aplicação de cada cliente deverá fornecer suas próprias configurações e sua própria conexão com o Supabase.

O Core não deve possuir credenciais fixas de nenhum cliente.

### Atenção à integração com Next.js

Não assuma que basta colocar todas as rotas do App Router dentro de um pacote npm.

Avalie cuidadosamente como compartilhar componentes, lógica de negócio, serviços e integrações sem criar problemas com:

- Server Components.
- Client Components.
- Server Actions.
- Route Handlers.
- Dependências do Next.js.
- Variáveis de ambiente.

Proponha uma estrutura que realmente funcione no ecossistema Next.js.

Se um pacote npm completo não for a melhor opção inicialmente, explique a alternativa mais simples e como ela poderá evoluir para um Core compartilhado.

---

## 7. Escalabilidade e manutenção

O objetivo é conseguir administrar aproximadamente 100 clientes.

Quero evitar que cada novo cliente se transforme em um projeto completamente diferente.

Planeje:

- Template de instalação.
- Provisionamento de novos clientes.
- Configuração individual do Supabase.
- Configuração de variáveis de ambiente.
- Deploy independente.
- Versionamento do Booking Core.
- Atualizações automatizadas.
- Migrations individuais.
- Monitoramento das instalações.
- Backup e recuperação.
- Documentação operacional.

Cada cliente deve poder ter sua landing page personalizada sem comprometer a estrutura do sistema de agendamento.

A arquitetura precisa permitir que eu corrija um problema no Core e distribua essa correção para as instalações dos clientes por meio de um processo controlado.

---

## 8. Design e experiência do usuário

Quero uma interface profissional, moderna e comercialmente atraente.

Não quero aparência de painel administrativo genérico.

Diretrizes:

- Design limpo e moderno.
- Interface responsiva.
- Boa experiência em celulares.
- Hierarquia visual clara.
- Navegação intuitiva.
- Componentes reutilizáveis.
- Feedback visual para ações.
- Estados de carregamento.
- Estados vazios bem projetados.
- Mensagens de erro compreensíveis.
- Acessibilidade.

A identidade visual da aplicação deverá ser personalizável por instalação.

A landing page de cada cliente poderá ter um design completamente diferente, enquanto o sistema de agendamento mantém sua estrutura funcional e permite personalização visual.

---

## 9. Estratégia de desenvolvimento

Não tente desenvolver tudo de uma vez.

Quero que o projeto seja dividido em fases.

### Fase 1 — Arquitetura

- Definir a arquitetura geral.
- Definir a estrutura de pastas.
- Definir como o Booking Core será compartilhado.
- Definir como cada cliente terá sua própria instalação.
- Definir a integração com Supabase.
- Definir a estratégia de versionamento e atualização.
- Apresentar um diagrama da arquitetura.
- Explicar as decisões técnicas em linguagem simples.

### Fase 2 — Fundação

- Criar o projeto.
- Configurar Next.js e TypeScript.
- Configurar Tailwind.
- Configurar Supabase.
- Definir os tipos.
- Criar a estrutura inicial do Core.
- Preparar migrations.
- Configurar testes.

### Fase 3 — Sistema de agendamento

- Serviços.
- Profissionais.
- Disponibilidade.
- Cálculo de horários.
- Agendamentos.
- Prevenção de conflitos.
- Confirmações.

### Fase 4 — Painel administrativo

- Autenticação.
- Dashboard.
- Gerenciamento de serviços.
- Gerenciamento de profissionais.
- Gerenciamento de horários.
- Gerenciamento de agendamentos.
- Configurações.

### Fase 5 — Área pública

- Página de agendamento.
- Seleção de serviços.
- Seleção de profissionais.
- Seleção de horários.
- Formulário do cliente.
- Confirmação.

### Fase 6 — Distribuição

- Preparar o modelo de instalação individual.
- Criar uma segunda instalação de teste.
- Conectar a segunda instalação a outro Supabase.
- Validar o isolamento entre as duas.
- Testar atualização do Core.
- Testar migrations em bancos independentes.
- Documentar o processo de implantação.

### Fase 7 — Produção

- Testes de segurança.
- Testes de integração.
- Testes de concorrência.
- Otimização.
- Logs e monitoramento.
- Documentação.
- Checklist de publicação.

---

## 10. Regras importantes para o desenvolvimento

1. Não desenvolva funcionalidades sem antes definir a arquitetura.
2. Não crie uma estrutura multi-tenant centralizada.
3. Não compartilhe banco de dados entre clientes.
4. Não misture lógica de negócio com componentes visuais sem necessidade.
5. Não coloque credenciais de clientes no código-fonte.
6. Não faça alterações destrutivas no banco sem migrations.
7. Não considere uma funcionalidade concluída sem testes.
8. Não esconda erros com soluções improvisadas.
9. Não crie abstrações desnecessárias.
10. Documente as decisões técnicas importantes.

Sempre que houver uma decisão arquitetural relevante, explique:
- Qual problema ela resolve.
- Quais alternativas existem.
- Por que essa opção foi escolhida.
- Qual será o impacto na manutenção.

Como estou desenvolvendo com auxílio de IA, mantenha a documentação clara e organizada. Não presuma que eu já conheço todos os conceitos de arquitetura.

---

## 11. Primeira tarefa

Antes de escrever qualquer código:

1. Analise todos os requisitos deste documento.
2. Proponha a arquitetura completa.
3. Explique como o Booking Core funcionará.
4. Explique como uma nova instalação será criada para um cliente.
5. Explique como uma atualização será distribuída para os clientes.
6. Explique como serão aplicadas as migrations em cada Supabase.
7. Apresente a estrutura de pastas sugerida.
8. Identifique riscos técnicos e pontos que precisam de decisões.
9. Apresente um plano de implementação por etapas.

**Não comece a implementação antes de apresentar essa proposta.**

Quero construir uma base sólida, que eu consiga manter sozinho com auxílio de ferramentas de IA e que possa crescer até aproximadamente 100 clientes sem precisar reconstruir toda a arquitetura.