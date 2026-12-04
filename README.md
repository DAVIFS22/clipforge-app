# ClipForge — site de download e atualizações

Site estático publicado na Vercel. O app Android lê `public/version.json` para saber se existe
uma versão nova e mostrar **"Atualizar agora"**. Os APKs ficam nas *Releases* deste repositório.

Publicação: feita pelo script `android/tools/release.ps1` do repositório de código
(ele gera o APK assinado, cria a release aqui, atualiza o `version.json` e faz o push — a Vercel publica sozinha).

`version.json`:

| campo | descrição |
|---|---|
| `versionCode` | número inteiro crescente (o app compara com o dele) |
| `versionName` | versão exibida (ex.: 2.1.0) |
| `apkUrl` | link direto do APK na release |
| `sha256` | checksum do APK (o app recusa downloads corrompidos) |
| `sizeBytes` | tamanho do APK |
| `notes` | novidades mostradas no app e no site |
| `mandatory` | `true` esconde o botão "Depois" |
| `publishedAt` | data ISO da publicação |
