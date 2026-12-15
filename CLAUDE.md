# Finanças Pessoais — instruções para agentes

- O visual segue a skill **estilo-mongarde** (instalada em `.claude/skills/estilo-mongarde`, versão em `VERSION`).
  Ao criar ou mudar telas, use as classes e tokens dela (`src/vendor/mongarde/`) e ícones Lucide via `Icon('nome')`
  (`src/js/icons.js`). Nada de emoji no lugar de ícone. Crédito: estilo de Matheus Mongarde (ZapFlow OS, MIT).
- `src/styles.css` é a camada do app sobre o estilo e só usa os tokens dele (`--superficie`, `--tinta-1`, `--acao`…).
- O mesmo `src/` roda no Electron (AppImage) e na Vercel (`vercel.json` publica `src/`, API em `api/`). Não use
  recursos externos (CDN, Google Fonts): o app precisa funcionar offline.
- Para publicar uma versão: aumente `version` no `package.json` e escreva `.github/release-notes.md`;
  o GitHub Actions gera o AppImage e a Release.
