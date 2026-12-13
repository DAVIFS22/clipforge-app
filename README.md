# ClipForge — site comercial e distribuição de atualização

Este é o projeto estático conectado à Vercel. O conteúdo comercial publicado em `public/` é gerado a partir do site existente em `clipforge-platform/apps/site/src`; a fonte de produto continua naquele projeto. O espelho é usado porque a Vercel publica este repositório por integração GitHub.

## Atualizar o site

1. Gere o site a partir de `clipforge-platform/apps/site`.
2. Copie a saída estática para `clipforge-app/public`, preservando `public/app`, `public/version.json` e `public/avisos.json`.
3. Confira CSP, redirects e que nenhum instalador público foi reintroduzido.
4. Envie o commit à branch `main`; a integração Vercel inicia um deployment novo.

O vídeo demonstrativo e o poster ficam em `public/media/`. A fonte e os créditos estão em `clipforge-platform/assets/video-sources/ATTRIBUTION.md`.

## Atualizações do aplicativo

`public/version.json` continua sendo o manifesto consultado pelos clientes compatíveis. As URLs de instaladores estão vazias e `downloadAvailable` está `false` até existir entrega privada validada por licença e releases assinadas. Não mude para `mandatory: true` antes de um binário instalável estar publicado e disponível para todos os clientes atingidos.
