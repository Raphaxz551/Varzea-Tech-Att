# Várzea Tech

**Plataforma web para gestão de futebol amador e organização de rachas.**
TCC do Curso Técnico de Desenvolvimento de Sistemas, Escola SENAI "Anchieta" Vila Mariana, São Paulo, 2026.

**Site no ar:** https://varzea-tech.netlify.app

**Equipe:** Eduardo Ferreira, Tiago Silva, Raphael De Jesus, Caio Cezar e Bruno Barbosa

---

## O problema

Rachas de várzea são organizados em grupos de WhatsApp, planilhas e papel: a lista de confirmados se perde, ninguém sabe quem pagou, falta goleiro e não existe histórico dos jogadores. As ferramentas profissionais são caras e complexas demais para o futebol recreativo.

## A solução

Uma plataforma web gratuita, que funciona no navegador do celular ou do computador, sem instalar nada:

- **Cadastro e login** com usuário, e-mail ou telefone
- **Busca de rachas** por bairro, arena ou tipo de campo (campo, society, futsal e areia)
- **Criar racha** com vagas, valor por jogador, regras, endereço (CEP preenche sozinho) e foto de capa
- **Confirmação de presença por posição** e **lista de espera automática**
- **Rachas semanais**: o próximo jogo é criado sozinho e quem não confirma a tempo libera a vaga
- **Rachas privados** com aprovação do organizador
- **Súmula** (gols e assistências), **avaliação entre jogadores** (técnica, fair play e pontualidade) e **ranking** do racha
- **Perfil do jogador** com estatísticas, **galeria de fotos** e **tema claro/escuro**
- **Dados compartilhados em tempo real**: um racha criado num aparelho aparece em todos os outros

## Estrutura do repositório

| Pasta | O que tem |
|---|---|
| `varzea-tech/` | O site (HTML, CSS e JavaScript), publicado no Netlify |
| `varzea-tech/index.html` | Página de apresentação animada (entrada do site) |
| `varzea-tech/inicio.html` | Página inicial do app (lista de rachas) |
| `varzea-tech/dados.js` | Camada de dados: conversa com o banco (Supabase) |
| `varzea-tech/config.js` | Endereço e chave pública do banco |
| `supabase/banco.sql` | Script do banco de dados (tabelas, regras de acesso, fotos) |
| `TCC/` | Back-end em Java com Spring Boot (API REST: usuários, partidas, posições) |
| `banco_de_dados/` | Banco local usado no desenvolvimento do back-end Java |

## Tecnologias

- **Front-end:** HTML5, CSS3 e JavaScript puro
- **Banco de dados na nuvem:** Supabase (PostgreSQL, autenticação, armazenamento de fotos e tempo real)
- **Back-end de estudo:** Java + Spring Boot + MySQL (pasta `TCC/`)
- **Hospedagem:** Netlify
- **Versionamento:** Git e GitHub

> O back-end em Spring Boot foi desenvolvido durante o curso e está neste repositório.
> Para publicar o sistema online de forma gratuita, a versão no ar usa o Supabase como banco e serviço de login.

## Como rodar

**Site:** abra a pasta `varzea-tech` com o Live Server do VS Code (ou qualquer servidor estático).
Com as chaves em `config.js`, ele usa o banco na nuvem; sem elas, salva tudo no navegador (modo local).

**Banco (Supabase):** veja o passo a passo em `supabase/COMO-LIGAR.md`.

**Back-end Java:** abra a pasta `TCC/` no IntelliJ e rode `TccApplication` (precisa de MySQL local, configurado em `src/main/resources/application.properties`).
