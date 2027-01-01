# Idle Multi-Viewer — Wiki Oficial

Bem-vindo à documentação completa do **Idle Multi-Viewer**, o hub desktop gratuito e de código aberto (Electron + TypeScript) para rodar vários jogos idle de navegador ao mesmo tempo no **Windows, Linux e macOS**, com sessões isoladas, economia real de CPU/RAM e Central de Lives integrada.

---

## Mapa da Documentação

| Guia | O que você encontra |
| --- | --- |
| [Primeiros Passos e Interface](./Primeiros-Passos-e-Interface.md) | Instalação (Windows, Linux, instalador por jogo), barras, layouts, zoom, atalhos, bandeja, idiomas e atualização em 1 clique |
| [Modos Eco e Economia de CPU](./Modos-Eco-e-Economia-de-CPU.md) | Economia de CPU/FPS (`Auto`, `Eco`, `Ultra`, `60 FPS`), suspensão de áudio, descarregar abas (0% CPU / 0 MB RAM), Monitor de Recursos, Modo Eco nativo (Huntera e MisterFC) e Resumo multi-conta |
| [Central de Lives (Twitch e Kick)](./Central-de-Lives.md) | Lives simultâneas por perfil (até 24), jogos parceiros suportados, pontos de canal, modos inteligentes de seleção, Modo Eco das Lives e Hibernação |
| [Perfis, Modo Híbrido e Extensões](./Perfis-Modo-Hibrido-e-Extensoes.md) | Sessões isoladas (`P1–P8`), detector de e-mails salvos, Modo Híbrido (Chrome/Edge oficial em grade para Login Google / Ronin) e Gerenciador de Extensões `.crx`/`.zip` |
| [Alertas, Discord e Lembretes](./Alertas-Discord-e-Lembretes.md) | Notificações do SO, alertas nativos do Huntera, ponte universal de alertas e crash no Discord Webhook e temporizadores/lembretes |
| [Catálogo de Jogos (32 jogos)](./Catalogo-de-Jogos.md) | Lista completa dos 32 jogos com limites oficiais de contas, selos de RMT verificados nos termos e links de instalador individual |
| [Como Adicionar um Novo Jogo](./Como-Adicionar-um-Novo-Jogo.md) | Como cadastrar um jogo próprio dentro do app **e** o passo a passo completo para contribuir um novo jogo no catálogo oficial via Pull Request |
| [Arquitetura, Privacidade e Contribuição](./Arquitetura-e-Contribuicao.md) | Estrutura do código (`main`, `preload`, `renderer`, `shared`), privacidade local, como rodar do código-fonte e rodar os testes |

---

## Visão geral rápida

- **Download pronto (sem precisar de Node.js):** [Releases / Latest](https://github.com/muinoscaio/idle-multi-viewer/releases/latest)
- **Código-fonte e histórico de versões:** [Repositório](https://github.com/muinoscaio/idle-multi-viewer) · [CHANGELOG.md](https://github.com/muinoscaio/idle-multi-viewer/blob/main/CHANGELOG.md)
- **Privacidade:** todos os cookies, logins, saves e configurações (`config.json`) ficam **100% locais no seu computador**. Nenhuma telemetria ou credencial sai da sua máquina.
