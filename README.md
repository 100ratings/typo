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

A escolha da lista é persistida nas configurações. Uma correspondência exata tem prioridade, incluindo grafias sem acento e palavras compostas sem espaços. O motor compara a geometria do teclado, combina 16 modelos de digitação (normal, deslocada na horizontal, vertical ou diagonal, com diferentes intensidades) e usa o score aprovado como peso de familiaridade. Reconhece múltiplas substituições por teclas vizinhas, omissões/toques extras e uma inversão consecutiva, desde que ao menos uma letra invertida esteja correta e a outra seja correta ou vizinha. Até dois toques extras ou duas omissões são considerados quando restam pelo menos cinco letras, com limite de alterações adicionais. Nunca combina omissão e inserção para simular uma troca distante. Resultados pertencem exclusivamente à lista selecionada, até três opções, ou Sem correspondência. A digitação bruta permanece armazenada, mas não aparece como sugestão. As listas não modificam o efeito visual nem as sugestões falsas. Dados locais preservados; nenhuma coleta nova e nenhum serviço externo.


Os scores são pesos relativos de familiaridade, baseados no Censo 2022 ([espelho de dados](https://github.com/ggustavowerlangg/ibge-nomes-2022)), normas brasileiras de evocação ([Bordignon et al., 2015](https://www.scielo.br/j/pusf/a/5rxdKhtv59tTh79rhT59Zzs/?lang=pt)), frequência lexical ([FrequencyWords](https://github.com/hermitdave/FrequencyWords), corpus CC BY-SA 4.0) e curadoria, não probabilidades de escolha medidas em apresentações.

## Validação do motor v1.0.19

A calibração comparou vários modelos e combinações de pesos em amostras simuladas separadas. O teste final, com semente diferente (31121774), executou 253.222 consultas: 247.222 digitações alteradas de palavras das quatro listas e 6.000 sequências aleatórias. Todas as sugestões foram verificadas contra a lista selecionada. Foram preservados 4.103 registros e 446 compostos. Testes de regressão adicionais verificaram o histórico, a revelação, as regras geométricas, o cache e a prioridade de entradas exatas.

| Cenário | v1.0.18: 1ª | v1.0.19: 1ª | v1.0.18: até 3ª | v1.0.19: até 3ª |
|---|---:|---:|---:|---:|
| Todos os erros simulados | 62,76% | 93,35% | 67,88% | 98,69% |
| Somente perfis já suportados anteriormente | 90,97% | 93,32% | 98,57% | 98,80% |
| Uma substituição vizinha | 98,58% | 98,25% | 99,57% | 99,56% |
| Duas ou três substituições vizinhas | 95,68% | 95,20% | 99,84% | 99,76% |
| Substituições + uma omissão/toque extra | 84,29% | 86,27% | 96,70% | 97,15% |
| Uma omissão | 82,69% | 88,41% | 95,22% | 95,76% |
| Um toque extra | 97,37% | 98,37% | 99,74% | 99,78% |
| Dois toques extras | 0,00% | 98,44% | 0,00% | 99,98% |
| Deslocamento horizontal | 89,42% | 96,68% | 99,17% | 99,85% |
| Deslocamento vertical | 89,62% | 93,19% | 99,15% | 99,59% |
| Muitas substituições independentes | 90,11% | 90,19% | 99,17% | 98,97% |
| Inversão de letras consecutivas | 16,01% | 99,62% | 16,39% | 99,73% |
| Inversão + substituição vizinha | 13,14% | 95,89% | 13,76% | 99,70% |
| Duas omissões | 0,00% | 78,75% | 0,00% | 94,84% |
| Duas omissões/toques extras + substituições | 0,00% | 84,78% | 0,00% | 95,33% |

Nos casos aleatórios, 760/6000 sequências receberam uma correspondência na versão anterior e 768/6000 na nova. Uma sequência aleatória pode coincidir com uma palavra real ou um erro fisicamente plausível: esse teste não mede uma taxa de erro real. As simulações não representam probabilidades medidas em iPhones ou apresentações reais; colisões entre palavras permanecem ambíguas, e uma palavra exata sempre tem prioridade. Nenhum candidato fora da categoria foi observado. Listas e scores individuais não foram modificados.

### Reproduzir

```sh
node tests/lexicon.test.js
git show 38b63bd89b0b428c2c19a530ced12698f6baa20c:engine.js > /tmp/typo-v1.0.18.js
node tests/benchmark.js /tmp/typo-v1.0.18.js 65 31121774
```

## Resposta tátil do teclado (v1.0.20)

As teclas e sugestões usam a área inteira do interruptor nativo transparente de
iOS, sem modificar o desenho do teclado. A captura de ponteiro pertence ao
controle tocado, e as posições compartilhadas entre layouts preservam o mesmo
elemento DOM e sua geometria. A repetição de apagar é vinculada ao dedo que
iniciou a pressão; o cancelamento, a perda de captura e a saída da edição
limpam o estado sem duplicar a digitação. O botão de teste usa o mesmo
interruptor. Em navegadores com a API de vibração, o caminho existente é mantido.

`node tests/haptics.test.js` verifica 21.000 interações sintéticas com os
manipuladores reais, cinco larguras de celular, transições, deslizes, cancelamentos,
toques sobrepostos, repetição e desativação da resposta tátil. Esses testes
verificam o software e os controles, não a vibração física do Taptic Engine.
A disponibilidade e a intensidade continuam sujeitas ao iOS e ao dispositivo.
O motor de identificação, as listas e os dados locais não foram alterados.

## Navegação e compartilhamento (v1.0.21)

O app abre diretamente uma nota pronta para digitar. O gesto de dois dedos para
baixo e a pressão longa na seta do editor abrem Configurações; a seta Notas
retorna à edição. O tutorial continua disponível nas Configurações. O modo de
abertura com uma captura personalizada continua acessível por Abrir pela imagem.

A seção Compartilhar configuração gera um link que contém uma cópia dos 23
ajustes atuais, em um fragmento de URL com formato versionado. A importação
valida os valores, aplica e salva as preferências locais; não inclui histórico,
capturas, imagens, texto da nota nem dados do armazenamento. O link não é
sincronizado com alterações posteriores. A opção Importar configuração permite
colar o link diretamente no PWA instalado. No iOS, ao importar no navegador,
um cookie temporário (24 horas, restrito ao caminho do app) também permite
transferir as preferências para uma nova instalação em versões compatíveis.
O cookie é descartado na instalação após a leitura; preferências já existentes
no PWA não são sobrescritas pelo cookie.

`node tests/presets.test.js` verifica 5.000 combinações de preferências,
links inválidos, migração simulada para o PWA e preservação de dados locais.

## Dois participantes (v1.0.22)

A passagem de A para B não depende mais de uma transição implícita entre
estados do efeito. Uma exclusão completa (inclusive Nova nota) preserva
a captura anterior e reinicia a sequência de linhas ou de pausas. Na
continuação, a saída da linha do efeito prepara a próxima linha-alvo,
inclusive quando a linha escolhida é 1. Com pausas, a primeira pausa de
retorno ao normal prepara a etapa de B; ao começar a digitar a palavra
forçada, novas pausas não interrompem sua conclusão.

A captura de A corresponde às teclas efetivamente pressionadas, incluindo
correções. B recebe a primeira correspondência do mesmo motor e lista
usados pela revelação, não o texto visual alterado nem os erros brutos de A.
Sem uma correspondência válida, não há força e B digita normalmente.
Palavras compostas recebem os espaços automaticamente. Retorno ou Concluir
preenche as letras restantes depois de B iniciar a digitação; apagar
letras rebobina a posição da força. A captura de A permanece no histórico.
Uma nova apresentação iniciada pelas Configurações reinicia a sessão.

`node tests/two-participants.test.js --exhaustive` valida 13.509
apresentações simuladas com as funções reais de digitação, captura,
revelação, exclusão e conclusão, o dicionário completo e as quatro listas.
São 1.200 combinações de modos, linhas, pausas, efeitos, bloqueio de espaço
e palavras exatas/alteradas; mais 12.309 apresentações para todas as 4.103
entradas das listas em cada modo, além das regressões específicas.
O teste usa um relógio determinístico e DOM simulado, não um iPhone físico.
