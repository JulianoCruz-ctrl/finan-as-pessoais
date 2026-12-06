# Finanças Pessoais

Aplicativo desktop offline para controle financeiro pessoal no Linux (AppImage).

## Como usar o AppImage

```bash
chmod +x Financas-Pessoais-1.1.0-x86_64.AppImage
./Financas-Pessoais-1.1.0-x86_64.AppImage
```

Se aparecer um erro sobre FUSE (comum no Ubuntu 22.04+), instale `libfuse2`
(`sudo apt install libfuse2` ou, no Ubuntu 24.04, `sudo apt install libfuse2t64`)
ou rode com `--appimage-extract-and-run`.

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

- `main.js` — processo principal (janela, salvamento em disco, backups, diálogos, PDF)
- `preload.js` — ponte segura entre a interface e o sistema
- `src/js/store.js` — modelo de dados e regras financeiras (faturas, parcelas, recorrências…)
- `src/js/views/*.js` — telas
- `src/js/forms.js` — formulários
- `src/styles.css` — visual

## Histórico de versões

- **1.1.0** — nova aba Investimentos; patrimônio total no painel; aportes nos relatórios.
- **1.0.0** — primeira versão.
