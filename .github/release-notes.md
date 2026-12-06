## Finanças Pessoais 1.2.0

### Novidades
- **Versão web**: o app agora também roda no navegador (computador e celular), publicado na Vercel
- **Sincronização na nuvem**: dados guardados num banco Upstash Redis, protegidos por senha (`APP_PASSWORD`)
- O app do computador pode se conectar à nuvem em **Configurações → Sincronização com a nuvem**
- Funciona sem internet: as alterações ficam guardadas e são enviadas quando a conexão volta
- Se o mesmo dado mudar em dois lugares, o app pergunta qual versão manter (a outra vira backup)
- Backups diários na nuvem (30 dias), com restauração pelas Configurações
- Layout adaptado para celular, com menu lateral e botão flutuante de novo lançamento
- Pode ser adicionado à tela inicial do celular como aplicativo

### Como instalar no computador
Baixe o `.AppImage` abaixo e abra com o AppImageLauncher (**Integrate and run**).
Seus dados ficam em `~/.config/financas-pessoais/` e não são afetados pela atualização.
