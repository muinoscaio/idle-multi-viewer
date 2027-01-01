# Primeiros Passos e Interface

Este guia cobre a instalação, a navegação no hub, layouts, atalhos de teclado, bandeja do sistema e atualizações automáticas.

---

## 1. Instalação

Baixe o executável pronto na página [Releases / Latest](https://github.com/muinoscaio/idle-multi-viewer/releases/latest):

- **Windows (64-bit):**
  - `Idle-Multi-Viewer-x.x.x-Setup-Win64.exe` — instalador padrão (NSIS).
  - `Idle-Multi-Viewer-x.x.x-Portable-Win64.exe` — versão portátil, basta baixar e abrir.
- **Linux (x86_64):**
  - `Idle-Multi-Viewer-x.x.x-Linux-x86_64.AppImage` — dê permissão (`chmod +x`) e execute. O app detecta automaticamente ambientes sem FUSE/userns e ajusta os parâmetros de lançamento.
- **macOS:** rode a partir do código-fonte com `npm start` ou gere o `.dmg` com `npm run dist:mac`.

> **Aviso do Windows SmartScreen:** como o app é gratuito, open-source e não usa certificado pago de assinatura de código, o Windows pode mostrar um alerta na primeira execução (*Mais informações → Executar assim mesmo*). Todos os binários são compilados diretamente pelo GitHub Actions a partir do código público.

### Instalador individual de um jogo só
Cada um dos 32 jogos do Catálogo tem seu próprio instalador sem número de versão no nome (sempre aponta para a release mais recente):

- **Windows:** `https://github.com/muinoscaio/idle-multi-viewer/releases/latest/download/Idle-Multi-Viewer-<id>-Setup-Win64.exe`
- **Linux:** `https://github.com/muinoscaio/idle-multi-viewer/releases/latest/download/Idle-Multi-Viewer-<id>-Linux-x86_64.AppImage`

Ao abrir um hub novo instalado por um desses arquivos, ele já inicia diretamente com aquele jogo no **Perfil 1**, sem precisar abrir o Catálogo primeiro. Já o instalador padrão (sem nome de jogo) abre o hub vazio direto na aba **Catálogo** para você montar sua seleção.

---

## 2. Interface em 2 barras

### Barra superior (navegação)
- **Catálogo:** busca, filtros (`Idle`, `MMO global`, `Web3`), limite oficial de contas, selo RMT e seção **Meus jogos** no topo.
- **Lives:** acesso à Central de Lives (Twitch e Kick).
- **Abas dos jogos:** cada jogo mostra seu atalho de teclado entre parênteses (ex.: `PokeIdle (Ctrl+1)`) e a contagem de perfis ativos.
  - Arraste as abas para reordenar.
  - Clique no **`×`** para remover o jogo (com opção de apagar ou manter os dados/logins salvos daquele site).
  - Em **Catálogo → Meus jogos**, clique no **alfinete** para tirar um jogo da barra superior **sem fechá-lo** — ele continua rodando e pode ser aberto por ali ou pelo atalho próprio.
- **⚙ Configurar:** abre o painel de configurações (Jogos, Perfis, Extensões, Atalhos, Alertas e Backup).
- **Ocultar abas opcionais:** em **⚙ Configurar**, você pode desligar a exibição das abas `Catálogo` e `Lives` se não usar.

### Barra inferior (controles e utilitários)
- **Esquerda (controles do jogo ativo):**
  - Botões **`P1` `P2` `P3` `P4`** (até `P8`) — liga ou desliga perfis daquele jogo em 1 clique (desligar libera a RAM na hora).
  - **Modo Foco / Sair Foco** (`Esc` também sai do modo foco).
  - **Zoom** (`-` / `100%` / `+`) — o zoom fica salvo tanto para o jogo inteiro quanto individualmente por perfil.
  - **Mudo global / por aba** — silencia no nível do Electron (também ativa a suspensão de Web Audio para economizar CPU).
  - **Pílula de Economia de CPU** (`⚡ CPU: Auto` / `🌿 CPU: Eco` / `🧊 CPU: Ultra` / `🔥 CPU: 60`) — alterna o modo do jogo atual em 1 clique.
  - Botões contextuais por jogo: **`⚡ Eco`** (Huntera e MisterFC), **`📊 Resumo`** (Huntera e PokeIdle com 2+ contas) e **`⚡ Lives`** (jogos com canais parceiros).
- **Direita (utilitários do hub):**
  - **Lembretes / Timers** (sino).
  - **Monitor de Recursos** (CPU, RAM real e Disco) — clique para abrir o modal detalhado.
  - **Limpar Cache** — limpa cache HTTP e code cache V8 sem pausar nenhum jogo ou live e sem deslogar.
  - **Tema Claro / Escuro (`☀` / `🌙`)** e **Idioma (`PT` / `EN` / `ES`)**.
  - **Versão (`v1.4.x`)** — clique para abrir o histórico de novidades (Changelog) a qualquer momento; quando houver atualização no GitHub, aparece o botão verde **`⬇ vX.Y.Z`** para atualizar em 1 clique preservando 100% dos seus perfis e logins.

---

## 3. Layouts de múltiplos perfis

Para jogos com mais de uma conta (respeitando o limite oficial de cada jogo), você pode escolher o layout por jogo:

| Layout | Descrição |
| --- | --- |
| `Tela Cheia` (`single-full`) | 1 painel ocupando toda a área útil |
| `Grid 2×2` (`grid-2x2`) | Grade com até 4 painéis simultâneos |
| `2 + 1 Largo` (`three-wide`) | 2 painéis em cima e 1 painel largo embaixo |
| `3 Centro` (`three-centered`) | 3 painéis com o terceiro centralizado |
| `Quadrante Único` (`single-quadrant`) | 1 painel compacto em quadrante |

Cada painel tem seu próprio cabeçalho com: uso de RAM/CPU individual, zoom individual, mudo individual, recarregar, foco (tela cheia), DevTools e botão **`×`** para desligar aquele perfil.

---

## 4. Atalhos de teclado

Por padrão:
- **`Ctrl+0`** → abre a aba **Lives**
- **`Ctrl+1` a `Ctrl+9`** → abre os 9 primeiros jogos fixados na barra superior
- **`Esc`** → sai do modo Foco (em jogos ou lives expandidas)

Você pode personalizar qualquer atalho (inclusive para o Catálogo e para jogos desafixados da barra) em **⚙ Configurar → Atalhos**, usando `Ctrl`/`Alt` + letra/número ou teclas **`F1` a `F10`**. Atalhos essenciais do sistema e dos jogos (`Ctrl+C`, `Ctrl+V`, `Ctrl+A`, `Ctrl+R`, `F11`, `F12`, `Alt+F4`, etc.) são protegidos para nunca interferirem na digitação dentro dos jogos.

---

## 5. Bandeja do sistema, janela e instância única

- **Bandeja (System Tray):** ao ativar em **⚙ Configurar → Perfis**, fechar a janela (ou clicar em `⏼`) minimiza o hub para a bandeja mantendo todos os jogos e lives rodando em segundo plano. O menu da bandeja permite restaurar, mutar áudio global, limpar cache, checar atualizações ou sair completamente.
- **Posição e tamanho da janela:** o app salva posição, tamanho e estado maximizado ao fechar.
- **Instância única:** abrir o executável novamente traz de volta a janela já aberta (inclusive se estiver oculta na bandeja), evitando duplicar processos.
- **Início com o sistema:** opcional em **⚙ Configurar**, com suporte a iniciar já minimizado na bandeja.
- **Changelog automático:** sempre que você atualiza para uma nova versão, o modal de **Novidades** abre automaticamente na primeira execução exibindo o que mudou.
