# Sinapse — Simulador Neural de Imersão

Simulador web de aquisição de **Inglês** e **Espanhol** para falantes de Português baseado em neurociência computacional:

- **Decodificação Auditiva Pura (Zero Texto Inicial):** cenários falados realistas com Web Speech API (`0.8x / 1.0x / 1.2x`), transcrição oculta até a tentativa e destaque palavra por palavra do que foi decodificado.
- **Produção Forçada sob Contexto (Swain):** problemas reais com 3 âncoras obrigatórias, nota de naturalidade (`0–100%`), reescrita nativa e análise de interferência do Português (L1).
- **Algoritmo FSRS v4.5 Real:** cálculo matemático de estabilidade (`S`), dificuldade (`D`), curva de esquecimento em lei de potência e *interleaving* automático em novos contextos.
- **Mapa de Lacunas Cognitivas:** métricas de velocidade de processamento auditivo, estruturas dominadas vs. interferência L1 e histórico de erros corrigidos.

---

## Como subir para o GitHub e ativar o GitHub Pages

1. **Crie um repositório vazio no GitHub** (ex.: `sinapse-simulador`).
2. **Envie o projeto para o repositório:**

```bash
git init
git add .
git commit -m "feat: initial Sinapse neural immersion simulator"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/SEU_REPO.git
git push -u origin main
```

3. **Ative o GitHub Pages via GitHub Actions:**
   - No repositório, acesse **Settings → Pages**.
   - Em **Build and deployment → Source**, selecione **GitHub Actions**.
   - O workflow `.github/workflows/deploy-pages.yml` executará `npm run lint`, `npm test`, `npm run build` e publicará o site automaticamente em `https://SEU_USUARIO.github.io/SEU_REPO/`.

> **Nota sobre caminhos relativos:** o `vite.config.ts` já usa `base: './'` e gera `dist/.nojekyll` e `dist/404.html`, então o site funciona tanto em subcaminhos (`/SEU_REPO/`) quanto em domínio próprio sem editar configurações.

---

## Conectando o motor Gemini no GitHub Pages

O **GitHub Pages** hospeda apenas arquivos estáticos (HTML/CSS/JS) e não executa servidores Node.js. A **Fila FSRS**, o **Mapa Cognitivo**, o `localStorage` e o áudio nativo (Web Speech API) rodam 100% no navegador.

Para gerar cenários dinâmicos e avaliações via **API do Gemini** no site publicado no GitHub Pages:

1. Publique o servidor Express incluído (`server.ts`, usando `npm run start`) em qualquer host Node.js (ex.: Google Cloud Run, Render, Railway ou Fly.io) com as variáveis de ambiente:
   - `GEMINI_API_KEY`: sua chave da API Gemini
   - `CORS_ORIGIN`: `https://SEU_USUARIO.github.io` (opcional; padrão `*` nas rotas `/api/*`)
2. No repositório do GitHub, acesse **Settings → Secrets and variables → Actions → Variables** e crie a variável:
   - `VITE_API_BASE_URL` = `https://url-do-seu-backend` (sem barra no final)
3. Dispare novamente o workflow em **Actions → Deploy Sinapse to GitHub Pages → Run workflow**.

---

## Desenvolvimento local

```bash
npm install
cp .env.example .env
# Preencha GEMINI_API_KEY no arquivo .env
npm run dev
```

O servidor local sobe em `http://localhost:3000`.

### Scripts úteis

- `npm run dev` — inicia o servidor Express + Vite em modo desenvolvimento (porta 3000)
- `npm run build` — gera o bundle estático pronto para GitHub Pages em `dist/`
- `npm run preview` — pré-visualiza o build estático localmente
- `npm run lint` — executa checagem de tipos TypeScript (`tsc --noEmit`)
- `npm test` — executa os testes unitários do motor FSRS, diff auditivo e cliente de API
