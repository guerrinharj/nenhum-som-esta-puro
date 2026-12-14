# NENHUM SOM ESTÁ PURO

Instalação interativa para uma única série harmônica. A sala começa com uma senoide de 110 Hz e um visitante em posição neutra. Cada corpo altera os pesos da mesma série.

## Abrir a versão compilada

Na raiz do projeto, com Python 3 e a pasta `dist` presente, execute

```sh
python3 -m http.server 5173 --bind 127.0.0.1 --directory dist
```

Abra [a instalação local](http://127.0.0.1:5173/) em Chrome ou Chromium com WebGL 2. Mantenha o terminal aberto. A origem local permite AudioWorklet e acesso à câmera mediante consentimento. Abrir o HTML diretamente pelo sistema de arquivos pode impedir esses recursos.

## Instalar a partir do código

Use Node.js 22.12+ da série 22 ou Node.js 24 com npm. No diretório do projeto, execute

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173
```

O postinstall copia o runtime WASM do MediaPipe. Para habilitar a webcam no navegador, com rede durante a preparação, execute

```sh
npm run model
npm run build
npm run preview -- --host 127.0.0.1 --port 5173
```

A simulação começa com o rastreamento desligado. Clique em **Câmera desligada** para ativar as mãos e solicitar permissão para a webcam. A janela Projection não liga a câmera. O app usa o Hand Landmarker em `public/hand.task` ou, quando ausente, tenta baixar o modelo oficial e armazená-lo no navegador. Para preparar a montagem offline, prefira executar `npm run model` antes de gerar o build. Outra opção é [baixar o modelo de mãos](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) e escolher **Menu → Tracking → Importar modelo de mãos**. Mantenha a mesma origem para conservar o cache. O antigo pose.task é incompatível.

Mostre uma ou duas mãos à câmera. A altura e a lateralidade acompanham a palma. Aproxime a palma da lente para estender o braço. O botão de estado no canto superior esquerdo desliga ou religa a câmera. Em Simulation, apenas as mãos do visitante manual recebem dados da webcam e o deslocamento continua virtual. Em Installation, todos os campos respondem exclusivamente às mãos.

## Percurso de escuta

1. Baixe o volume do equipamento antes de abrir a página. O áudio inicia automaticamente quando permitido pelo navegador. Se necessário, clique em **Iniciar áudio**. Use ⌃ para abrir o monitor recolhido. A barra H01 corresponde à fundamental.
2. A simulação começa em primeira pessoa. Arraste na metade esquerda ou direita da sala para mover a mão correspondente. Use a roda sobre cada metade para estender ou recolher o braço. Um clique sem arrastar no chão desloca o corpo. Selecione **Topo** e clique no centro de H05. Observe o quinto componente em 550 Hz. Use WASD ou setas para sair. Em **Primeira pessoa**, Q e E giram o corpo.
3. Em **Corpo**, use **Erguer braços**. Arraste uma das mãos e aproxime-se de uma parede. Em **Galeria**, as mãos se movem principalmente em altura e lateralidade. Em **Topo**, ajuste a profundidade.
4. Adicione visitantes com **+ Visitante**. Cada novo visitante entra em Auto walk e você mantém o controle do visitante atual. Em Corpo, selecione V1 ou V2. Use Auto walk, Gestos ou Imóvel. A pausa interrompe a movimentação automática e o deslocamento. Os parâmetros manuais continuam editáveis.
5. Clique numa barra para abrir **Harmonics**. O volume destacado na sala corresponde ao campo escolhido. Teste MAJOR, DOMINANT ou EXTENDED. **Corporal** devolve o controle às articulações.
6. Remova todos os visitantes em Corpo. Após o release, apenas H01 permanece. **Panic** silencia a saída. **Retomar** restaura o áudio.
7. Abra **Menu → Projection**, mova a nova janela para a outra tela e clique na imagem para alternar tela cheia. Mantenha uma única janela de controle aberta.

**Menu** reúne os modos e as ferramentas do editor em Space, Harmonics, Tracking, Acoustics, Audio routing e Settings. Esc fecha o painel. O botão ao lado da câmera recolhe o monitor. Em Settings, salve ou transfira o projeto. O JSON inclui o impulso WAV em base64. Na versão de produção, o ZIP inclui o aplicativo, os recursos disponíveis, o JSON e o WAV. Descompacte, sirva a pasta com `python3 -m http.server 5173 --bind 127.0.0.1` e importe o JSON em Settings. A importação recarrega a página e tenta iniciar o áudio novamente. Os auxiliares nativos são distribuídos no código-fonte.

## Verificação

```sh
npm run build
npm test
npx playwright-core install chromium --only-shell
npm run e2e
```

O teste Playwright intercepta as requisições da origem local e entrega os arquivos de dist. Gera sala.png, projecao.png e editor.png. Consulte [validação e limitações](LIMITACOES.md) antes de qualquer abertura ao público.

- [Arquitetura e protocolo dos sensores](ARQUITETURA.md)
- [Equipamentos, calibração e operação](INSTALACAO.md)
- [Diretrizes de continuidade](AGENTS.md)
# nenhum-som-esta-puro
