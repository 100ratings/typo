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

A escolha da lista é persistida nas configurações. Uma correspondência exata tem prioridade, incluindo grafias sem acento e palavras compostas sem espaços. O motor compara a geometria do teclado, combina 16 modelos de digitação (normal, deslocada na horizontal, vertical ou diagonal, com diferentes intensidades) e usa o score aprovado como peso de familiaridade. Reconhece múltiplas substituições por teclas vizinhas, omissões/toques extras e uma inversão consecutiva, desde que ao menos uma letra invertida esteja correta e a outra seja correta ou vizinha. Até dois toques extras ou duas omissões são considerados quando restam pelo menos cinco letras, com limite de alterações adicionais. A busca principal não combina omissão e inserção para simular uma troca distante. A partir da v1.0.24, uma busca secundária de recuperação avalia combinações adicionais quando a primeira não é suficientemente convincente (ver validação abaixo). Resultados pertencem exclusivamente à lista selecionada, até três opções, ou Sem correspondência. A digitação bruta permanece armazenada, mas não aparece como sugestão. As listas não modificam o efeito visual nem as sugestões falsas. Dados locais preservados; nenhum serviço externo.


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


## Identificação avançada (v1.0.24)

O aplicativo não solicita permissões do iOS. Cada apresentação começa com
uma explicação explícita sobre a análise da palavra e das posições dos toques,
a alteração do texto exibido, a revelação ao apresentador e o histórico local.
O próprio participante escolhe aceitar ou digitar normalmente, sem captura,
sem análise das posições e sem alteração. As teclas ficam inativas enquanto
a escolha está pendente. A escolha não é salva como preferência nem enviada
por links. Na passagem de A para B, há uma nova confirmação específica:
B é informado de que seu texto pode ser substituído pela palavra identificada
de A; sem a escolha de B, não ocorre substituição. As posições dos toques de
B não são analisadas e suas palavras não são registradas no histórico.
Uma nova apresentação exige uma nova escolha. As capturas anteriores
continuam no aparelho, sem nova análise dos registros não autorizados.

O motor principal continua priorizando a palavra exata (inclusive grafias sem
acentos e compostos sem espaços), mantém as teclas fisicamente adjacentes e
preserva a lista aprovada. O segundo motor é consultado apenas em entradas
com pelo menos seis letras, quando o primeiro não encontra candidato ou sua
pontuação relativa é fraca. Ele avalia até três operações estruturais, incluindo
omissões, toques extras e inversões (até duas inversões, sem combiná-las com
uma terceira operação). Exige evidência de letras corretas e separa omissão
e inserção por pelo menos duas letras alinhadas para evitar equivaler uma
troca distante a uma edição arbitrária. O novo candidato só assume a
primeira posição se superar o original por uma margem calibrada; também
pode contribuir com alternativas sem substituir a primeira escolha.

A calibração lexical é independente para nomes, animais, objetos e países,
com novos pesos de omissão, familiaridade e toques repetidos quando a melhor
hipótese original indica omissões/toques extras. Os pesos das palavras, as
quatro listas (4.103 registros, 446 compostos), o dicionário comum e a
geometria/visual do teclado permanecem iguais.

Para pequenos erros de toque, o motor também usa a distância relativa ao
centro da tecla pressionada (quantizada a 1/32 do espaçamento efetivo entre
teclas). Não armazena coordenadas de tela, nem retém posições de letras
digitadas fora do efeito. Os deslocamentos das letras capturadas ficam
somente na memória da nota enquanto a digitação está ativa, são removidos
ao apagar as letras, terminar a edição, passar para B ou iniciar outra nota.
O histórico salva somente a leitura lexical resultante, já prevista no modelo
de dados existente, com marcador de origem para preservar a mesma palavra
na revelação, no histórico e na força. Capturas antigas não são recalculadas pelo novo motor. Sem informações de toque, o motor continua
funcionando normalmente. Nada é enviado a serviços externos.

### Validação independente

A comparação com v1.0.23 foi executada com três conjuntos finais de dados
sintéticos, totalizando 402.083 consultas de entrada, além dos conjuntos de
calibração e dos testes de regressão. A proporção dos erros simulados não
representa a frequência de erros de espectadores reais.

| Cenário final | Casos | v1.0.23: 1ª | v1.0.24: 1ª | v1.0.23: até 3ª | v1.0.24: até 3ª |
|---|---:|---:|---:|---:|---:|
| Erros do benchmark original | 247.229 | 93,23% | 93,43% | 98,68% | 98,74% |
| Erros normais (stress independente) | 40.970 | 93,27% | 93,29% | 98,72% | 98,67% |
| Erros combinados severos | 58.158 | 11,10% | 74,04% | 12,37% | 81,33% |
| Duas inversões | 7.538 | 13,59% | 81,75% | 14,06% | 82,65% |
| Inversão + letra extra | 7.538 | 15,64% | 94,55% | 17,54% | 98,61% |
| Três letras extras | 6.282 | 0,00% | 97,04% | 0,00% | 99,12% |
| Três omissões | 1.982 | 0,00% | 80,07% | 0,00% | 92,08% |
| Omissão + toque extra | 7.518 | 10,64% | 63,65% | 11,05% | 73,11% |
| Toques com posições simuladas | 27.338 | 93,88% | 95,29% | 96,79% | 97,18% |

No teste de toques, a v1.0.24 sem deslocamentos subiu para 94,10% na primeira
previsão; com os deslocamentos, 95,29%. Nos 12.000 controles aleatórios dos
dois benchmarks textuais, o número de sequências aceitas passou de 1.472
para 1.612 (12,27% para 13,43%). Isto mede a aceitação de ruído sintético,
não uma taxa de falsos positivos de apresentações reais. A expansão não
garante melhoria em cada caso individual; duas palavras igualmente
plausíveis a partir das mesmas teclas continuam ambíguas. A prioridade à
grafia exata permanece absoluta, e a recuperação de entradas muito curtas é
limitada deliberadamente.

Todos os resultados foram restringidos à categoria selecionada. Testes
de regressão validaram 4.103 grafias exatas e 446 compostos, 13.509
apresentações de dois participantes, 21.000 interações de teclado (mais os
casos de alinhamento de toques em cinco larguras), 5.000 combinações de
preferências e o isolamento das evidências de toque. A simulação de teclado
e o modelo de toques não medem o comportamento físico de um iPhone real.

### Reproduzir

```sh
git show f06efa4b4587570742391159a359868cc9c30cda:engine.js > /tmp/typo-v1.0.23.js
node tests/benchmark.js /tmp/typo-v1.0.23.js 65 61779321
node tests/recovery-benchmark.js /tmp/typo-v1.0.23.js 19836719 2
node tests/touch-benchmark.js /tmp/typo-v1.0.23.js 97172911 4
node tests/recovery.test.js
node tests/lexicon.test.js
node tests/haptics.test.js
node tests/presets.test.js
node tests/two-participants.test.js --exhaustive
```
