# Restauração com dados sintéticos

Este teste independente usa PostgreSQL 17 e uma pequena estrutura representativa do agendamento. Os dados são definidos integralmente em `fixture.sql`.

Execute `bash tests/backup-synthetic/run.sh` com os clientes PostgreSQL 17 disponíveis e uma conexão local descartável já configurada pelas variáveis usuais do cliente. O usuário do banco precisa conseguir criar bancos de teste.

O script cria dois bancos com nomes exclusivos, exporta o primeiro em formato custom e prepara o schema do segundo a partir do catálogo. Em seguida, restaura os dados na ordem das dependências e compara contagens e resumos dos registros. O encerramento remove os dois bancos criados pelo teste e seus arquivos temporários.

O teste verifica a passagem dos dados sintéticos pelas ferramentas PostgreSQL. A estrutura representativa não substitui as migrations oficiais. Auth, Storage e os mecanismos específicos do Supabase ficam fora deste teste. O arquivo de backup real não é utilizado.
