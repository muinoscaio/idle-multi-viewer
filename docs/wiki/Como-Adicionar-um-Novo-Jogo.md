# Como Adicionar um Novo Jogo

Existem duas formas de adicionar um novo jogo ao **Idle Multi-Viewer**:
1. **Para uso pessoal (direto no app, em 10 segundos)** — sem mexer em código.
2. **Para o Catálogo oficial do projeto (via Pull Request)** — disponível para todos os usuários com capa, traduções e instalador próprio.

---

## Parte 1 — Adicionando um jogo no seu próprio app (Usuário)

### Opção A: Jogo que já está no Catálogo
1. Abra a aba **Catálogo** na barra superior.
2. Use a busca ou os filtros (`Idle`, `MMO global`, `Web3`) para encontrar o jogo.
3. Escolha quantos perfis deseja ativar (respeitando o limite exibido no card) e clique em **Adicionar**.

### Opção B: Qualquer outro jogo de navegador (URL personalizada)
1. Clique em **⚙ Configurar** no canto superior direito.
2. Na aba **Jogos**, clique em **+ Adicionar jogo**.
3. Preencha:
   - **Nome:** como o jogo aparece na barra de abas.
   - **URL:** endereço completo `https://...` (apenas `http://` e `https://` são aceitos por segurança).
   - **Perfis ativos:** selecione `P1`, `P2`, `P3`, `P4`…
   - **Layout:** `Tela Cheia`, `Grid 2×2`, `2 + 1 Largo`, `3 Centro` ou `Quadrante Único`.
   - **Modo de abertura:** **Embutido no app** (padrão) ou **Chrome/Edge oficial** (para jogos com Login Google ou carteira Web3).
   - **Economia de CPU (FPS):** deixe no padrão global ou escolha `Auto`, `Eco`, `Ultra` ou `60 FPS` só para esse jogo.
   - **Abrir automaticamente ao iniciar** *(opcional)*: carrega o jogo em segundo plano assim que o hub abre.
4. Salve. O jogo já aparece na barra superior com sessão isolada por perfil.

---

## Parte 2 — Adicionando um jogo ao Catálogo oficial (Desenvolvedor / Pull Request)

Se você quer incluir um novo jogo no catálogo público do repositório, siga este checklist completo (todos os passos são validados automaticamente pela suíte de testes):

### Passo 1 — Conferir regras oficiais do jogo (ToS)
Antes de abrir o PR, verifique diretamente nos Termos de Serviço / Regras oficiais do jogo:
- **Limite de contas (`accounts.limit`):** número exato permitido por pessoa (ou `null` se não existir regra pública — nunca invente ou assuma permissão).
- **RMT oficial (`rmt`):** adicione **somente** se o próprio jogo oferece venda/saque oficial por dinheiro real (`Pix`, `USDT`, `USDC`, `FLOWER` ou `PIXEL`). Nunca marque RMT para negociações informais fora do jogo.
- **Restrição de idade (+18)** e se o jogo precisa de **Modo Híbrido** (`launchMode: 'external'`) ou **`keepBackgroundFps: true`**.

### Passo 2 — Adicionar a entrada em `src/shared/catalog.ts`
Adicione o objeto em `GAME_CATALOG`:
- **`id`:** apenas letras minúsculas e números (`^[a-z][a-z0-9]*$`), sem colidir com palavras reservadas do instalador (`idle`, `multi`, `viewer`, `setup`, `win64`, `linux`, `appimage`, `exe`, `portable`).
- **`categories`:** ao menos uma entre `'idle'`, `'global-mmo'`, `'web3'`. Todo jogo idle deve incluir `'idle'`.

Exemplo:
```ts
{
  id: 'meujogo',
  name: 'Meu Jogo Idle',
  url: 'https://meujogo.com/',
  accentColor: '#3b82f6',
  categories: ['idle'],
  description:
    'RPG idle brasileiro de navegador com caçadas automáticas e mercado entre jogadores.',
  tags: ['BR', 'RPG', 'Mercado'],
  accounts: {
    limit: 1,
    note: 'Cada pessoa só pode ter 1 conta.',
  },
  // Opcional — somente se houver saque oficial no jogo:
  // rmt: { payouts: ['Pix'] },
  // Opcional — para Login Google / Web3:
  // launchMode: 'external',
  // Opcional — para física em Canvas que precisa de FPS em 2º plano:
  // keepBackgroundFps: true,
},
```

### Passo 3 — Adicionar a capa oficial (`760×399` `.webp`)
Salve a arte promocional oficial do jogo em:
```text
src/renderer/covers/<id>.webp
```
- Formato: **WebP** (`760×399` px, proporção `1.90:1`).
- A suíte de testes (`src/tests/config-store.test.ts`) verifica que **todo** jogo do catálogo possui sua respectiva capa `.webp`.

### Passo 4 — Adicionar traduções (PT-BR → EN e ES)
O teste `src/tests/messages.test.ts` é estrito e falha se qualquer texto novo ficar sem tradução ou se sobrar entrada órfã.

Em `src/renderer/messages-data.ts`:
- Adicione a tradução exata `[Inglês, Espanhol]` para:
  - `description` do novo jogo;
  - `accounts.note` (caso use uma frase nova que ainda não exista no arquivo);
  - `rmt.note` (se preenchido);
  - Qualquer tag nova em `tags` (tags como `'BR'`, `'RPG'`, `'Pixel Art'`, `'MMO'` ou já cadastradas como `'Mercado'`, `'Automação'` não precisam ser duplicadas).

### Passo 5 — Atualizar testes e documentação
1. Em `src/tests/config-store.test.ts`, se o novo jogo tiver `'idle'` em `categories`, incremente a contagem esperada em:
   ```ts
   assert.equal(idle.length, 28); // atualizar com o novo total
   ```
2. Se usar link de indicação, liste o jogo na seção de transparência do `README.md` e `README.en.md`.
3. Atualize o `CHANGELOG.md` e a tabela de [Catálogo de Jogos](./Catalogo-de-Jogos.md).

### Passo 6 — Validar com `typecheck` e testes
```bash
npm run typecheck
npm test
```
Todos os testes (incluindo traduções, capas, limites de conta e detecção de nome de instalador) devem passar com **0 falhas**.

### Bônus automático no release
Você **não precisa** alterar nada no workflow de release: na próxima tag `vX.Y.Z`, o script `scripts/game-installers.mjs` lê `GAME_CATALOG` automaticamente e gera os instaladores individuais Windows (`Setup-Win64.exe`) e Linux (`AppImage`) para o novo jogo.
