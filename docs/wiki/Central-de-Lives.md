# Central de Lives (Twitch e Kick)

A aba **🔴 Lives** foi feita para acompanhar transmissões parceiras de jogos idle, acumular pontos de canal e resgatar drops/bônus sem abrir dezenas de abas pesadas no navegador.

---

## 1. Lives simultâneas por conta (até 24 lives)

Você pode logar contas **diferentes** de Twitch e Kick em cada perfil (`P1`, `P2`, `P3`, `P4`… ou `Isolada`) e deixá-las farmando **ao mesmo tempo**:

- Trocar o perfil selecionado na Central de Lives **não fecha** as lives que já estão rodando nos outros perfis.
- Cada perfil pode abrir até **12 lives** (limite global simultâneo de **24 lives** somando todas as contas).
- A faixa **Contas das lives** no topo mostra o status de login de cada perfil (`T ✓` / `K ✓`), quantas lives estão ativas naquele perfil e atalhos rápidos para fazer login na Twitch ou Kick.
- Cada card exibe o selo do perfil dono (`P1`, `P2`, …).
- Clicar em um link de live da Twitch ou Kick **dentro de um jogo** abre a transmissão automaticamente na sessão do perfil daquele jogo (sem afetar links de OAuth ou vínculo de conta).

---

## 2. Jogos com detecção automática de parceiros

A detecção é **100% local e somente leitura** (usa apenas os endpoints públicos ou as respostas que a própria aba aberta do jogo já recebe, sem enviar tokens para fora):

| Jogo | Plataformas | Como o hub detecta |
| --- | --- | --- |
| **PokeIdle** | Twitch / Kick | Leitura passiva da lista oficial recebida na aba aberta do jogo |
| **UOIdle** | Twitch / Kick | Endpoint público da Kick + status oficial da Twitch pela aba logada do UOIdle |
| **Farm Ricochet** | Twitch / Kick | Endpoints oficiais de parceiros usando cookies da sua sessão logada |
| **Poke Away** | Twitch / Kick | Leitura passiva de `/api/streaming/partners` na aba aberta do jogo |
| **PokeAFK** | Twitch / Kick | Leitura passiva da lista de parceiros atualizada pelo jogo a cada 2 minutos |
| **MisterFC** | Twitch | Leitura passiva de `live.state` na aba aberta do jogo (`/play`) |
| **MineIdle** | Twitch / Kick | Consulta pública do canal parceiro oficial (`OiEuSouDG`) |

Em **Jogos das lives**, você escolhe por perfil quais jogos entram ao clicar em **`⚡ Carregar Lives Online`**.

---

## 3. Pontos de canal e modos inteligentes de seleção

O hub lê os saldos de pontos de canal separadamente para cada perfil (com consulta em lote somente leitura na Twitch e leitura de cards na Kick) e destaca com **`★`** os canais que já atingiram o limite de resgate (**300 pts na Twitch** / **200 pts na Kick**).

Ao clicar em **`⚡ Carregar Lives Online`**, escolha como o hub prioriza quais canais abrir:

| Estratégia | Comportamento |
| --- | --- |
| **Pontos: equilibrar** (`fair`) | Rodízio justo entre jogos e plataformas |
| **Pontos: mais pontos** (`most-points`) | Prioriza os canais onde você já tem maior saldo acumulado |
| **Pontos: perto do resgate** (`nearest-redeem`) | Prioriza canais prontos para resgate (`★`) ou mais próximos da meta |

Você também pode filtrar por plataforma (**Twitch + Kick**, **Só Twitch** ou **Só Kick**), buscar canais, ordenar os cards por pontos e **fixar canais manuais** (que abrem automaticamente caso nenhum parceiro esteja ao vivo).

---

## 4. Modos de exibição e áudio

- **🙈 Oculto (`hidden`):** lives rodando em segundo plano sem vídeo na tela, mostrando apenas cards com o status real do player (`🟢 Rodando · App mudo`, avisando se pausar ou precisar de ação).
- **◳ Mini (`mini`):** mini-quadros compactos encaixados no canto inferior direito.
- **⊞ Grade (`grid`):** grade completa de players.
- **⛶ Ver / Chat:** expande qualquer live em tela cheia com chat habilitado (`Esc` volta).

### Silenciado sem perder drops
O hub muta cada live **no nível do `WebContents` do Electron** — o player interno da Twitch/Kick continua com som ativo, evitando o bug de players pausarem ou pararem de contar drops/pontos quando mutados no site.

### Modo Eco e Hibernação
- **Qualidade `160p`** aplicada na Twitch e na Kick.
- **Modo Eco das Lives:** bloqueia chat WebSocket, emotes, avatares e thumbnails (mantendo vídeo HLS, auth e drops 100% ativos).
- **Hibernar / Restaurar:** pausa todas as lives liberando 100% da RAM delas e reabre tudo igual em 1 clique.
