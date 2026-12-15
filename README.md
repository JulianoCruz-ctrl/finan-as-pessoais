# Finanças Pessoais

Aplicativo desktop offline para controle financeiro pessoal no Linux (AppImage).

## Como usar o AppImage

```bash
chmod +x Financas-Pessoais-1.3.0-x86_64.AppImage
./Financas-Pessoais-1.3.0-x86_64.AppImage
```

Se aparecer um erro sobre FUSE (comum no Ubuntu 22.04+), instale `libfuse2`
(`sudo apt install libfuse2` ou, no Ubuntu 24.04, `sudo apt install libfuse2t64`)
ou rode com `--appimage-extract-and-run`.

## Versão web (Vercel) e sincronização

O mesmo app roda no navegador (computador e celular) a partir da Vercel, com os dados guardados na nuvem
num banco **Upstash Redis** e protegidos por senha. O app do computador pode sincronizar com essa nuvem.

### Configurar na Vercel (uma vez)

1. Importe este repositório na Vercel (o arquivo `vercel.json` já define tudo: site em `src/`, API em `api/`).
2. Na aba **Storage** do projeto, crie/conecte um banco **Upstash for Redis** (plano gratuito).
   Isso cria as variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN`.
3. Em **Settings → Environment Variables**, crie `APP_PASSWORD` com a senha que você usará para entrar.
4. Faça um novo deploy (**Deployments → ⋯ → Redeploy**).
5. Abra o endereço do site: ele pede a senha. Em `/api/status` dá para conferir se banco e senha estão configurados.

### Conectar o app do computador

Em **Configurações → Sincronização com a nuvem**, informe o endereço do site e a senha.
Na primeira conexão, os dados do computador são enviados para a nuvem (se ela estiver vazia).

### Como a sincronização funciona

- Cada dispositivo guarda uma cópia local (arquivo no computador, armazenamento do navegador) e funciona offline.
- Toda alteração é enviada para a nuvem; os outros dispositivos baixam a versão nova ao abrir, ao voltar
  para a janela e a cada minuto.
- Se o mesmo dado mudou em dois lugares antes de sincronizar, o app pergunta qual versão manter e
  guarda a outra como backup.
- A nuvem guarda um backup por dia (últimos 30 dias), listado em **Configurações**.
- Trocar `APP_PASSWORD` na Vercel desconecta todos os dispositivos.

### API

| Rota | Uso |
|---|---|
| `GET /api/status` | situação da configuração (sem segredos) |
| `POST /api/login` | `{ password }` → `{ token }` (10 tentativas erradas bloqueiam o IP por 15 min) |
| `GET /api/data` | dados atuais (`?since=REV` responde só se mudou) |
| `PUT /api/data` | `{ baseRev, data, force }` grava; responde 409 se a nuvem mudou |
| `GET /api/backups` | lista backups diários (`?date=AAAA-MM-DD` baixa um) |

## Onde ficam os dados

- Dados: `~/.config/financas-pessoais/financas-dados.json`
- Backups automáticos (1 por dia, últimos 30): `~/.config/financas-pessoais/backups/`

Nada é enviado para a internet. Em **Configurações** há exportação/restauração de backup (.json),
exportação de CSV e importação de extratos bancários em CSV.

## Funcionalidades

- **Painel**: saldo, receitas/despesas do mês, resultado, faturas, alertas, gráficos de 12 meses,
  despesas por categoria, saldo realizado e previsto, próximos vencimentos.
- **Lançamentos**: receitas, despesas e transferências; filtros, busca, etiquetas, seleção em massa,
  duplicar, parcelamento, repetição, exportação e importação CSV.
- **Contas a pagar/receber**: calendário mensal, atrasados, próximos 7/30 dias, confirmação de pagamento.
- **Contas**: corrente, poupança, carteira, investimentos; ajuste de saldo; extrato; evolução do saldo.
- **Cartões de crédito**: faturas por mês (fechamento/vencimento), compras parceladas, estornos,
  pagamento de fatura, limite usado/disponível, histórico de faturas.
- **Fixos e salário**: receitas e despesas recorrentes (mensal, semanal, quinzenal, anual) geradas automaticamente.
- **Investimentos**: Tesouro Direto (Selic, Prefixado, IPCA+, Renda+, Educa+, Reserva), CDB/LCI/LCA, ações, FIIs,
  ETFs, fundos, previdência e cripto; aportes, resgates, rendimentos recebidos, atualização do valor de mercado
  (individual ou em lote), rentabilidade, alocação por tipo e evolução. Aportes podem debitar da conta sem contar como despesa.
- **Orçamentos**: limite mensal por categoria ou geral, com ritmo de gasto.
- **Metas**: objetivos de economia com depósitos, retiradas e valor mensal necessário.
- **Relatórios**: semanal, mensal, anual e personalizado, com comparação ao período anterior,
  destaques automáticos, exportação CSV e PDF.
- Tema claro/escuro, ocultar valores (Ctrl+H), desfazer (Ctrl+Z), atalhos de teclado.

## Visual

Interface no **estilo de [Matheus Mongarde](https://github.com/matheusmongarde)** ([ZapFlow OS](https://github.com/matheusmongarde/zapflow), licença MIT),
aplicado com a skill [estilo-mongarde](https://github.com/xCONEx/estilo-mongarde), que fica instalada em
`.claude/skills/estilo-mongarde` para o Claude Code usar neste projeto. Os arquivos do estilo estão em
`src/vendor/mongarde/` com o aviso de licença (`LICENSE-ZapFlow.txt`). Ícones [Lucide](https://lucide.dev) (ISC),
fontes Plus Jakarta Sans e IBM Plex Mono (SIL OFL), todos servidos localmente.

## Baixar

A versão mais recente do AppImage fica na página **Releases** deste repositório.
Quando a versão do `package.json` muda na branch `main`, o AppImage é gerado e publicado automaticamente (GitHub Actions,
arquivo `.github/workflows/release.yml`), usando as notas de `.github/release-notes.md`.

## Desenvolvimento

Requer Node.js 18+.

```bash
npm install
npm start            # roda o app em modo desenvolvimento
npm run dist         # gera o AppImage em dist/
```

Estrutura:

- `api/` — funções da API na Vercel (login, dados, backups)
- `vercel.json` — configuração do site na Vercel
- `src/js/sync.js` — sincronização com a nuvem
- `src/js/platform-web.js` — adaptação para rodar no navegador
- `main.js` — processo principal (janela, salvamento em disco, backups, diálogos, PDF)
- `preload.js` — ponte segura entre a interface e o sistema
- `src/js/store.js` — modelo de dados e regras financeiras (faturas, parcelas, recorrências…)
- `src/js/views/*.js` — telas
- `src/js/forms.js` — formulários
- `src/styles.css` — visual

## Histórico de versões

- **1.3.0** — novo visual (estilo Mongarde): menu lateral flutuante e recolhível, cartões bento, medidores de vidro, ícones Lucide, tema claro/escuro na barra de cima.
- **1.2.0** — versão web na Vercel, sincronização na nuvem com senha, layout para celular.
- **1.1.0** — nova aba Investimentos; patrimônio total no painel; aportes nos relatórios.
- **1.0.0** — primeira versão.
