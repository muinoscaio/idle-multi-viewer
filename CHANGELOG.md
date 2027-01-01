# Changelog

Todas as mudanças relevantes do **Idle Multi-Viewer** são registradas neste arquivo.

## [1.4.16] — 2027-01-01

### 🛠️ Correção de modais invisíveis nos modos de Economia de CPU
- **Modais de confirmação e diálogos voltam a abrir normalmente** nos modos **Auto**, **Eco** e **Ultra** (como confirmar venda no PokeIdle e modais com animação de entrada em outros jogos).
- **Aba visível nunca mais recebe override de CSS:** mesmo no modo **Ultra**, apenas o `requestAnimationFrame` é limitado (`10 FPS`) enquanto você está olhando o jogo.
- **Substituição de `animation-play-state: paused` em abas ocultas:** agora usa duração instantânea (`0.001ms`, 1 iteração) para parar animações infinitas sem nunca congelar modais em `opacity: 0` e sem travar eventos `animationend`.
- **Correção de race condition no `insertCSS`** que podia deixar o CSS de pausa preso numa aba após trocar de aba ou recarregar o painel.

## [1.4.15] — 2026-12-31

### 🎮 2 novos jogos no Catálogo (agora são 32!)
- **Arrakiss** (idle brasileiro de deserto e profecia em pixel art com caçadas automáticas, criptas em grupo, Arena e mercado — 1 conta por pessoa, 18+).
- **Factoridle** (jogo idle brasileiro de automação de fábricas no navegador com esteiras, pesquisa, co-op e progresso offline — 1 conta por pessoa, 18+).
- Capas oficiais, traduções completas (`PT-BR`, `EN`, `ES`) e instaladores individuais para ambos os jogos.

## [1.4.14] — 2026-12-31

### ⚡ Economia real de CPU, FPS por jogo e abas inativas a 0% CPU
- **Limitador inteligente de CPU/FPS por jogo e global** (barra inferior, Monitor de Recursos e **Configurar → Jogos**):
  - **Automático (padrão):** `60 FPS` quando a aba está visível e `2 FPS` + pausa de animações CSS quando oculta, desfocada no modo foco 1×1 ou minimizada na bandeja.
  - **Eco (`20 / 1 FPS`)** e **Ultra Eco (`10 / 0,5 FPS`)** para domar jogos pesados em Canvas/WebGL sem travar o farm.
  - Limita apenas `requestAnimationFrame` e animações CSS — **`setTimeout`, `setInterval`, WebSockets e farm continuam rodando a 100%**.
- **Suspensão automática de Web Audio (`AudioContext`) em abas mutadas:** instalado em `document-start` antes do carregamento do jogo, zerando o consumo de CPU da thread de áudio em abas silenciadas.
- **Pausa de animações CSS nas Lives ocultas** quando o Modo Eco das Lives está ativo (mantendo vídeo e drops intactos).
- **Monitor de Recursos turbinado:** ordenação por **CPU ou RAM**, destaque visual para abas pesadas, botão inline de modo de CPU em cada jogo e **💤 Descarregar / Descarregar inativas** para liberar **0% CPU e 0 MB RAM** de jogos em segundo plano sem perder logins.

### 🎮 5 novos jogos no Catálogo (agora são 30!)
- **RO Classic Idle** (até 4 contas · RMT oficial `USDT` via Solana).
- **Leveling Idle 2D** (RPG idle brasileiro estilo Solo Leveling).
- **Blood Idle** (MMORPG idle estilo Tibia com cavebot oficial no servidor).
- **Sigma Project** (Pokémon idle brasileiro, até 2 contas, 18+).
- **Farm RPG** (clássico RPG idle global super leve, 1 conta).
- Instaladores individuais gerados automaticamente para todos os jogos novos.

### 📋 Novidades no próprio app & Lives mais rápidas
- **Modal de Novidades / Changelog integrado no app:** abre automaticamente ao atualizar de versão (e pode ser reaberto clicando no número da versão).
- **Leitura instantânea de pontos na Twitch** em lote (somente leitura) + limpeza periódica automática de cache HTTP/V8 em sessões longas.

## [1.4.13] — 2026-12-21

### 👥 Lives simultâneas por conta (Twitch e Kick por perfil)
- **Login de Twitch e Kick diferente para cada conta de jogo** rodando **ao mesmo tempo** (sugestão do [@cod_rna](https://x.com/cod_rna)):
  - Trocar o perfil na Central de Lives (`P1`, `P2`, `P3`, `P4` ou `Isolada`) **não fecha mais** as lives que já estão rodando nos outros perfis.
  - Agora dá para logar `twitch1 / kick1` no **P1**, `twitch2 / kick2` no **P2**, e assim por diante — e deixar **todas as contas farmando drops e pontos em paralelo**, inclusive no mesmo canal (limite simultâneo ampliado para até **24 lives** somando todos os perfis).
  - Nova faixa **Contas das lives (Twitch/Kick por perfil)** no topo da Central de Lives mostrando o status de login (`T ✓` / `K ✓`), quantas lives estão farmando em cada perfil e atalhos rápidos para entrar na Twitch/Kick de cada conta.
  - Cada live aberta (nos cards em segundo plano, no Mini Cantinho, na Grade e no Catálogo) exibe o selo do perfil dono (`P1`, `P2`, …).
  - Pontos de canal agora são salvos e lidos **separadamente por perfil**.
  - Clicar em um link de live dentro de um jogo já abre a stream automaticamente na sessão Twitch/Kick daquele perfil.
  - Hibernar e Restaurar preservam o perfil de cada live aberta.

### ⭐ Pontos de canal e algoritmo inteligente nas Lives
- **Novos modos de escolha ao clicar em Carregar Lives Online:**
  - `Pontos: equilibrar` (rodízio justo entre jogos e plataformas).
  - `Pontos: mais pontos` (prioriza canais com maior saldo acumulado).
  - `Pontos: perto do resgate` (prioriza quem já atingiu ou está mais perto de **300 pts na Twitch** / **200 pts na Kick**).
- **Saldo de pontos direto nos cards** da Central de Lives: ao carregar ou atualizar a lista, o hub sonda os canais ao vivo (plataformas logadas) com indicador de progresso, entende valores abreviados (`1,2K`, `1,2 mil`, `3M`), destaca saldos prontos para resgate com `★` e corrige a leitura na Twitch (que antes juntava um "100" na frente do saldo).
- **Filtro de plataforma:** seletor `Twitch + Kick / Só Twitch / Só Kick` na barra das Lives.

### 🎨 Novo layout da Central de Lives
- Container ampliado (`1560px`) aproveitando melhor monitores widescreen.
- Faixa de controles unificada (filtro de jogos por perfil + abertura manual lado a lado), chips com contador de lives ao vivo e cards redesenhados com faixa sutil da plataforma, pontos em destaque e menos ruído visual.
- Busca rápida por canal/jogo, filtro `Todas / Twitch / Kick` e ordenação `Mais viewers / Mais pontos` direto na lista de canais.
- Corrigido o corte visual no seletor `Máx: 12` da barra das Lives.

### 🔒 Instância única, votação no IdleHub.io e e-mails por perfil
- **Votação no IdleHub.io direto no navegador padrão:** links do `idlehub.io` (como o voto do UOIdle) agora abrem automaticamente no seu navegador padrão (Chrome/Edge/Firefox) com o nick já preenchido na URL, onde a verificação humana da Cloudflare funciona normalmente. Demais popups agora também têm menu com botão direito (**Abrir no navegador padrão**, **Copiar endereço** e **Recarregar**).
- **Trava real de instância única (`instance.lock` por PID):** impede que duas cópias do hub abram ao mesmo tempo e corrompam cookies/sessões dos perfis, encerrando processos órfãos presos na bandeja quando necessário.
- **Contas detectadas nos perfis:** em **⚙ Configurar → Perfis**, o botão **↻ Verificar e-mails salvos** varre o armazenamento local de cada perfil e lista o e-mail logado nos jogos que salvam essa informação localmente (como o ValorIdle).

---

## [1.4.12] — 2026-12-19

- **MultiPoke Idle no Catálogo:** adicionado com limite de até **4 treinadores por jogador** na mesma conta e sem etiqueta RMT (conferido no contrato oficial do jogo).
- Instalador próprio gerado automaticamente para o MultiPoke Idle.

---

## [1.4.11] — 2026-12-19

- **ValorIdle com até 4 contas:** limite atualizado de 1 para 4 perfis no Catálogo e na edição de jogos existentes.

---

## [1.4.10] — 2026-12-18

- **Legends Idle no Catálogo:** idle de LoL feito por fã, em alpha (24 jogos no catálogo + instalador próprio).

---

## [1.4.8] — 2026-12-18

- **Atalhos customizáveis por aba:** cada aba exibe seu atalho (`Ctrl+1`, `F1`…), configurável em **⚙ Configurar → Atalhos**.
- **Meus jogos** no topo do Catálogo com alfinete para ocultar um jogo da barra sem fechá-lo.
- Primeiro uso abre direto no Catálogo vazio e cada jogo passou a ter um **instalador próprio**.
- **PokeAFK** na Central de Lives e **Naruto Idle Online** no Catálogo.
- Documentação em inglês (`README.en.md`).

---

## [1.4.7] — 2026-12-17

- **Janela restaurada como você deixou:** reabre maximizada ou na última posição e tamanho.
- Reabrir pelo ícone com o hub minimizado na bandeja traz a janela existente de volta.

---

## [1.4.6] — 2026-12-17

- **Etiqueta oficial de RMT no Catálogo** (Pix, USDT, USDC ou token do jogo).
- **Zoom salvo** por jogo e por tela ao reabrir o hub.
- **CraftIdle** adicionado ao Catálogo.

---

## [1.4.5] — 2026-12-17

- **Aba Catálogo** com 21 jogos, capas, filtros, busca e respeito ao limite oficial de contas por jogo.
- **Resumo (`📊`)** no Huntera e PokeIdle reunindo todas as contas em uma única tela.
- **Modo Eco (`⚡ Eco`)** também no MisterFC, alertas universais no Discord, lembretes com notificação, até 8 perfis, abas reordenáveis, exportar/importar configuração, limite de ~60 FPS em monitores de alta taxa e tradução completa em inglês e espanhol.

---

## [1.4.4] — 2026-12-16

- **Huntera nativo** (até 4 contas) com **Modo Economia real (`⚡ Eco`)** somente leitura, Hunt Analyzer, alertas e integração com Discord Webhook.

---

## [1.4.0] — 2026-12-16

- Novo visual em 2 barras, monitor de CPU/RAM/Disco por aba e por perfil e Central de Lives integrada.

---

## [1.3.0] — 2026-12-15

- Modo bandeja do sistema (System Tray) e gerenciador de extensões Chrome por perfil (`.crx` / `.zip` / unpacked).

---

## [1.2.0] — 2026-12-15

- Redesign de interface com temas Escuro e Claro, modo híbrido Chrome/Edge para login Google/Ronin e atualizador em 1 clique pelo GitHub.

---

## [1.1.2] — 2026-12-15

- Central de Lives com Twitch e Kick, atalho ⚡ Lives nos jogos e interceptação de links de stream direto para a aba Lives.
