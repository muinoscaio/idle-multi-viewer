# Modos Eco e Economia de CPU e RAM

Manter vários jogos de navegador abertos ao mesmo tempo costuma fritar o processador e devorar gigabytes de RAM. O **Idle Multi-Viewer** combina **cinco camadas independentes de economia** — cada uma para uma necessidade diferente.

---

## 1. Economia de CPU / FPS por jogo e global (`CPU Saver`)

Controla o custo visual dos jogos embutidos **sem interferir na lógica de farm**.

### Os 4 modos disponíveis

| Modo | Aba visível (na tela) | Aba em 2º plano (oculta / minimizada) | Quando usar |
| --- | --- | --- | --- |
| **⚡ Auto (`balanced`)** *(padrão)* | `60 FPS` (nativo) | `2 FPS` + animações CSS paradas | Uso diário na maioria dos jogos |
| **🌿 Eco (`eco`)** | `20 FPS` | `1 FPS` + animações CSS paradas | Jogos pesados em Canvas/WebGL mesmo quando abertos |
| **🧊 Ultra (`ultra`)** | `10 FPS` | `0,5 FPS` + animações CSS paradas | Economia máxima mantendo a aba viva |
| **🔥 60 FPS (`off`)** | `60 FPS` (sem limite) | `60 FPS` (sem limite) | Jogos que precisam de 60 FPS contínuos |

> **Jogos com `keepBackgroundFps`:** jogos baseados em física de Canvas em tempo real (como o *Farm Ricochet*) podem ativar a opção de manter FPS suave em segundo plano (`30 FPS` no Auto, `15 FPS` no Eco, `5 FPS` no Ultra).

### Como funciona por baixo dos panos (e por que o farm não para)
1. **Injeção em `document-start` (`src/preload/game-cpu-saver.ts`):** o limitador é instalado antes mesmo de frameworks como PixiJS, Phaser, React ou Vite carregarem e guardarem referências originais.
2. **Apenas `requestAnimationFrame` é cadenciado:** o hub **nunca** mexe em `setTimeout`, `setInterval`, `WebSocket` nem `fetch`. Timers de jogo, combate, heartbeats e comunicação com o servidor continuam normais.
   - *(Observação técnica: se algum jogo específico acoplar sua própria lógica de jogo dentro de `requestAnimationFrame` em vez de timers/servidor, use o modo **60 FPS** ou `keepBackgroundFps` naquele jogo.)*
3. **Suspensão automática de Web Audio (`AudioContext`) em abas mutadas:** muitos jogos de navegador continuam consumindo ~20% de CPU por aba na thread de áudio (`AudioOutputDevice`) mesmo quando a aba está no mudo. Ao mutar uma aba (ou o hub), o Idle Multi-Viewer suspende automaticamente todos os `AudioContext`/`webkitAudioContext` daquela página — zerando o gasto da thread de áudio — e retoma na hora em que você desmuta.
4. **Animações CSS em abas ocultas sem quebrar modais:**
   - **Em abas visíveis**, o hub **nunca** aplica override de CSS (nem no modo Ultra), garantindo que modais, popups e animações de interface abram normalmente.
   - **Em abas ocultas**, o hub injeta um CSS reversível com duração instantânea (`0.001ms`, `1` iteração) que encerra loops infinitos de CSS sem congelar elementos em `opacity: 0` e disparando `animationend` normalmente. Ao voltar para a aba, o CSS é removido na hora.

### Onde configurar
- **Pílula na barra inferior:** 1 clique alterna o modo do jogo atual (`Auto → Eco → Ultra → 60`).
- **Monitor de Recursos:** botão inline em cada jogo + seletor de **CPU padrão** do hub.
- **⚙ Configurar → Jogos:** escolha individual por jogo ou *"Usar padrão global do hub"*.

---

## 2. Descarregar abas inativas (`0% CPU` e `0 MB RAM`)

Diferente da Economia de CPU (onde a aba continua aberta e conectada), **Descarregar** encerra o processo Chromium da aba mantendo sua sessão/login salvos em disco.

- **Consumo após descarregar:** **0% CPU** e **0 MB RAM** para aquele jogo.
- **Comportamento:** a aba para de rodar enquanto estiver descarregada. Ao clicar na aba novamente, ela recarrega em 1 clique já logada.
- **Ideal para:**
  - Jogos que rodam 100% no servidor ou têm progresso offline (você só entra para coletar/ajustar e descarrega depois).
  - Jogos que você pausou temporariamente mas quer manter prontos na barra.
- **Como usar:** abra o **Monitor de Recursos** (barra inferior direita) e clique em **`💤 Descarregar`** em um jogo específico, ou em **`💤 Descarregar inativas`** no rodapé para descarregar todas as abas em segundo plano de uma vez.

---

## 3. Monitor de Recursos e Limpeza de Cache

Clique no indicador de CPU/RAM na barra inferior direita para abrir o **Monitor de Recursos**:
- **Medição real de memória:** usa `PSS` no Linux e `privateBytes` no Windows, evitando contar memória compartilhada do Chromium duas vezes.
- **Ordenação por CPU ou RAM** com destaque visual de alerta quando alguma aba passa do ponto.
- **Ações diretas:** alterne o modo de CPU ou descarregue abas direto do monitor.
- **Limpar Cache (`trimMemory`):** limpa cache HTTP e V8 code cache de todos os perfis em 1 clique (e também periodicamente em sessões longas) **sem pausar jogos nem lives e sem perder logins**.
- **Proteção contra vazamento de memória:** cada painel roda com limite de heap V8 (`--max-old-space-size=256`).

---

## 4. Modo Eco Nativo (Huntera e MisterFC) + Resumo Multi-Conta

Alguns jogos contam com integrações nativas **100% somente leitura** que substituem a página pesada do navegador por um painel nativo ultraleve:

### ⚡ Huntera Eco (`src/main/huntera-eco.ts`)
- Fecha a aba Chromium pesada do Huntera (**economizando ~400–800 MB de RAM e quase 100% da CPU/GPU por conta**) mantendo uma conexão WebSocket **somente leitura** usando sua sessão já logada — sem automação nem comandos de jogo.
- Exibe dashboard completo ao vivo: HP/MP/Stamina (12h), XP e tempo estimado pro próximo nível (TTL), Gold, Coins, Cap, XP Scroll, Hunt Analyzer (`XP/h`, `Raw XP/h`, `Profit/h`, `Loot`, `Waste`, principais itens), Mochila/Satchel, Skills, Preys, Imbuements, Bestiário, Rotas e Party (DPS/HPS).
- Suporta **`⚡ Eco`** por conta ou **`⚡ Eco todos`** para todas as contas (`P1–P4`), e botão **`▶ Abrir jogo`** para voltar ao navegador em 1 clique.

### ⚡ MisterFC Eco (`src/main/misterfc-eco.ts`)
- Painel nativo **somente leitura** do clube sem precisar manter a aba pesada aberta, acompanhando elenco, treinos no CT, obras na sede, liga, várzea e alertas de manutenção.

### 📊 Resumo Multi-Conta (Huntera e PokeIdle)
- Disponível para **Huntera** e **PokeIdle** quando há **2 ou mais perfis embutidos** ativos.
- Reúne todas as suas contas em uma única tela consolidada com situação da caçada, XP/h, ganhos/drops e alertas — sem precisar alternar entre telas.

---

## 5. Modo Eco das Lives e Hibernação

Na aba **🔴 Lives**:
- **Qualidade `160p`** automática na Twitch e na Kick para reduzir drasticamente banda e decodificação de vídeo.
- **Modo Eco das Lives:** bloqueia WebSockets de chat, emotes, avatares e miniaturas mantendo o stream HLS, autenticação e contagem de drops/pontos intactos — além de pausar animações CSS quando ocultas.
- **Hibernar / Restaurar:** hiberna todas as lives abertas para **0 MB RAM** e restaura exatamente os mesmos canais e perfis com 1 clique.
