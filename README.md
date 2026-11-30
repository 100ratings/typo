# TYPO PT-BR

Versão de testes local para avaliação de Lloyd Barnes, com autorização para adaptar a interface original e publicar a demonstração. Créditos do conceito original: Lloyd Barnes / Fourth Floor. Agradecimentos a Ryan Chard pelo efeito de dois participantes.

## Escopo

- Português brasileiro exclusivo, com o dicionário fornecido de 271.018 palavras para o efeito visual e as sugestões do teclado
- Quatro listas de identificação: Nomes (1.967, padrão), Animais (316), Objetos (1.616), Países (204), scores revisados de 100 a 1000
- Efeito local, dois participantes no mesmo aparelho, histórico local e revelação por pressão longa
- Sem login, licença, Peek remoto, API, servidor original ou transmissão de capturas
- PWA standalone, Safe Areas, temas do sistema e Cache Busting sem verificações periódicas
- Editor TYPO com identidade visual própria e acesso a letras acentuadas

## Teste local

`python3 -m http.server 8000`

Abra `http://localhost:8000/` no navegador. O service worker torna o aplicativo utilizável offline após o carregamento inicial. A verificação de versões permanece dependente de rede.

## Publicação

Atualizar a versão em `version.json`, `app.js`, `sw.js`, `index.html` e no manifesto de forma consistente. Não limpar localStorage, IndexedDB ou capturas durante a atualização. Testar no endereço publicado e em PWA instalada no iPhone.

## Identificação da palavra

A escolha da lista é persistida nas configurações. Uma correspondência exata tem prioridade, incluindo grafias sem acento e palavras compostas sem espaços. Para erros, o motor aceita substituições por teclas imediatamente vizinhas e até uma letra omitida ou extra plausível, usa o número de erros e o score para ordenar até três candidatos cadastrados, e mostra Sem correspondência quando nenhum candidato existe. A digitação bruta permanece armazenada, mas não aparece como sugestão. As listas não modificam o efeito visual nem as sugestões falsas. Dados locais preservados.

Os scores são pesos relativos de familiaridade, baseados no Censo 2022 ([espelho de dados](https://github.com/ggustavowerlangg/ibge-nomes-2022)), normas brasileiras de evocação ([Bordignon et al., 2015](https://www.scielo.br/j/pusf/a/5rxdKhtv59tTh79rhT59Zzs/?lang=pt)), frequência lexical ([FrequencyWords](https://github.com/hermitdave/FrequencyWords), corpus CC BY-SA 4.0) e curadoria, não probabilidades de escolha medidas em apresentações.
