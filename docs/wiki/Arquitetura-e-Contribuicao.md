# Arquitetura, Privacidade e Contribuição

Este guia técnico resume como o **Idle Multi-Viewer** é organizado por dentro, onde os dados são armazenados e como contribuir com segurança.

---

## 1. Arquitetura do projeto (`src/`)

```text
src/
├── main/          # Processo principal Electron (janelas, WebContentsView, IPC, tray, updater)
│   ├── views.ts             # Gerenciador de painéis de jogos, layout, CPU Saver e descarregamento
│   ├── lives.ts             # Central de Lives (Twitch/Kick), Eco blocker, hibernação e pontos
│   ├── live-discovery.ts    # Detecção somente leitura de canais parceiros
│   ├── huntera-eco.ts       # Modo Eco nativo somente leitura do Huntera
│   ├── misterfc-eco.ts      # Modo Eco nativo somente leitura do MisterFC
│   ├── pokeidle-summary.ts  # Resumo multi-conta somente leitura do PokeIdle
│   ├── external-browser.ts  # Modo Híbrido (Chrome/Edge oficial em grade)
│   ├── extensions.ts        # Carregamento seguro de extensões .crx / .zip / pasta
│   ├── metrics.ts           # Medição real de CPU/RAM (PSS no Linux, privateBytes no Windows)
│   ├── ipc.ts               # Handlers IPC validados com checagem de origem
│   ├── updater.ts           # Auto-update seguro validando domínios oficiais do GitHub
│   └── tray.ts              # Bandeja do sistema e menu rápido
├── preload/
│   ├── controls.ts          # Ponte segura (contextBridge) para a UI do renderer
│   └── game-cpu-saver.ts    # Preload sandboxed em document-start (rAF pacer + AudioContext)
├── renderer/
│   ├── app.ts               # Interface principal (barras, modais, monitor, configurações)
│   ├── catalog-view.ts      # Tela de Catálogo e Meus jogos
│   ├── eco-views.ts         # Dashboards nativos (Huntera Eco, MisterFC Eco, Resumo)
│   ├── covers/*.webp        # Capas oficiais dos jogos (760×399)
│   ├── messages-data.ts     # Dicionário PT-BR -> [EN, ES] da interface e catálogo
│   └── index.html / styles.css
├── shared/        # Lógica pura compartilhada e testável sem Electron
│   ├── catalog.ts           # Catálogo oficial de 32 jogos + limites + RMT
│   ├── cpu-saver.ts         # Planos de CPU/FPS, PAUSE_ANIMATIONS_CSS e script de rAF/áudio
│   ├── lives.ts             # Regras de Lives, estratégias de pontos e filtros
│   ├── shortcuts.ts         # Resolução e proteção de atalhos de teclado
│   ├── changelog.ts         # Parser de CHANGELOG.md e release notes
│   └── types.ts / ipc.ts
├── config/
│   ├── defaults.ts          # Configuração inicial (hub novo abre no Catálogo)
│   └── store.ts             # Persistência atômica, normalização e sanitização de exportação
└── tests/         # Suíte de testes automatizados (node:test — 129+ testes)
```

### Regra importante de build (`renderer` ESM vs `shared` CJS)
O comando `npm run build` executa `tsc -p tsconfig.renderer.json` seguido de `tsc -p tsconfig.json`, o que compila `dist/shared/*.js` em **CommonJS**.
Por isso, arquivos dentro de `src/renderer/*.ts` devem importar de `../shared/*.js` **apenas com `import type`** (nunca valores em tempo de execução).

---

## 2. Privacidade e dados locais

- **Onde ficam os dados:**
  - **Windows:** `%APPDATA%\idle-multi-viewer\`
  - **Linux:** `~/.config/idle-multi-viewer/`
  - **macOS:** `~/Library/Application Support/idle-multi-viewer/`
- **Conteúdo:** `config.json` (jogos, perfis, zoom, atalhos, alertas, timers) e partições Chromium isoladas (`Partitions/profile-*` e `Partitions/lives`).
- **Zero telemetria:** o hub não envia dados de uso, e-mails, cookies ou tokens para servidores externos.
- **Exportar / Importar configuração:** em **⚙ Configurar**, você pode fazer backup do seu `config.json`. URLs de Discord Webhook são removidas automaticamente na exportação.

---

## 3. Rodar do código-fonte e testar

Pré-requisito: **Node.js 20+**

```bash
git clone https://github.com/muinoscaio/idle-multi-viewer.git
cd idle-multi-viewer
npm install

# Rodar em desenvolvimento
npm start

# Validar tipos TypeScript e toda a suíte de testes
npm run typecheck
npm test

# Gerar pacotes locais
npm run dist:win    # Windows (Setup + Portable)
npm run dist:linux  # Linux (AppImage)
npm run dist:mac    # macOS (DMG)
```

---

## 4. Como contribuir

1. Abra uma branch a partir da `main`.
2. Mantenha todas as strings visíveis ao usuário dentro do sistema de traduções (`L\`...\`` + `messages-data.ts` em PT-BR, EN e ES).
3. Garanta que `npm run typecheck && npm test` passe 100% antes de abrir o Pull Request.
4. Para adicionar novos jogos ao catálogo, siga o guia [Como Adicionar um Novo Jogo](./Como-Adicionar-um-Novo-Jogo.md).
