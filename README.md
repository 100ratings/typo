# TYPO PT-BR

Versão de testes local para avaliação de Lloyd Barnes, com autorização para adaptar a interface original e publicar a demonstração. Créditos do conceito original: Lloyd Barnes / Fourth Floor. Agradecimentos a Ryan Chard pelo efeito de dois participantes.

## Escopo

- Português brasileiro exclusivo, com o dicionário fornecido de 271.018 palavras
- Efeito local, dois participantes no mesmo aparelho, histórico local e revelação por pressão longa
- Sem login, licença, Peek remoto, API, servidor original ou transmissão de capturas
- PWA standalone, Safe Areas, temas do sistema e Cache Busting sem verificações periódicas
- Editor TYPO com identidade visual própria e acesso a letras acentuadas

## Teste local

`python3 -m http.server 8000`

Abra `http://localhost:8000/` no navegador. O service worker torna o aplicativo utilizável offline após o carregamento inicial. A verificação de versões permanece dependente de rede.

## Publicação

Atualizar a versão em `version.json`, `app.js`, `sw.js`, `index.html` e no manifesto de forma consistente. Não limpar localStorage, IndexedDB ou capturas durante a atualização. Testar no endereço publicado e em PWA instalada no iPhone.
