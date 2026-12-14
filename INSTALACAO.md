# Montagem e operação

## Equipamentos

- Laptop com navegador WebGL 2, alimentação contínua e saída de vídeo para segunda tela.
- Interface com quatro saídas de linha independentes, quatro caixas ativas, suportes comerciais, cabos adequados e controle físico de nível e corte.
- Projetor ou painel, superfície de projeção, adaptadores e cabos de vídeo.
- Webcam para protótipo ou câmeras de profundidade comerciais com computadores e SDKs compatíveis. Verifique o campo de visão e a cobertura efetiva no local. Não conte com uma única câmera cobrindo os 64 m².
- Trena, fita de marcação removível, medidor de nível sonoro calibrado e demarcações impressas. Preveja passagem protegida dos cabos e montagem por equipe habilitada.

## Montagem e calibração espacial

1. Meça a sala. Em Space, ajuste largura, comprimento e altura. A referência inicial é 8 × 8 × 3,5 m. A tela ocupa 68% da largura da parede em Z negativo. As caixas ficam em X = ±40% da largura e Z = ±41% do comprimento. A planta numera S1 à esquerda junto à tela, S2 à esquerda no fundo, S3 à direita junto à tela e S4 à direita no fundo.
2. Em Tracking, informe as posições físicas, orientação, alcance e abertura de cada câmera. A planta indica setores nominais de cobertura, que podem ultrapassar as paredes. Confira obstruções no local.
3. Selecione um componente em Harmonics. Ajuste sua superfície, centro, forma, dimensões e articulações. Use a vista Topo para piso e Axonométrica ou Orbital para as outras superfícies. O raio controla cilindros e esferas. Largura e comprimento controlam retângulos. A profundidade do teto precisa alcançar as mãos levantadas. Ative Volumes 3D para conferir interferências.
4. Para impressão, defina a escala em Space e exporte a planta. Para cada adesivo selecione o harmônico e exporte seu SVG ou PDF. Em 1/1 as medidas são naturais, com 5 cm de margem por lado. Confira um diâmetro conhecido sem ajuste automático de impressão. Para formatos muito grandes use SVG ou uma escala reduzida combinada com a gráfica. A planta é uma vista em planta com posições e cotas de altura dos campos elevados. Separe fisicamente as demarcações de parede e teto usando os arquivos individuais.
5. Teste primeiro Mock em Tracking. Clique em Aplicar e conectar. Em seguida use a fonte física e habilite Articulações. Marque o centro e dois pontos conhecidos nos eixos X e Z. Com uma pessoa de referência, alinhe a origem, ajuste rotação, razão entre distância real e observada e altura do piso. Confira as mãos, limites e regiões de sobreposição com duas pessoas. Ajuste a intensidade e o release observando o espectro. Valide novamente com público em movimento.

## Opções de câmera

**MediaPipe** requer o modelo preparado conforme README, uma webcam disponível e permissão do navegador. Ative a câmera pelo botão da simulação. O detector acompanha até duas mãos e usa o tamanho aparente da palma como aproximação da profundidade. A rotação da mão também afeta essa estimativa. Ajuste espelhamento conforme a orientação.

**Vision no macOS** usa o framework local do sistema e as ferramentas de linha de comando do Xcode. Na raiz do projeto, com o servidor da aplicação rodando em outro terminal, execute

```sh
npm run camera:build
WIDTH=14 LENGTH=14 npm run camera
```

Permita o acesso à câmera pelo terminal. Selecione WebSocket e aplique. Enquadre as mãos. A largura aparente da palma controla a profundidade estimada. Interrompa com Ctrl+C.

**Câmera de profundidade** requer um adaptador do SDK do fabricante que gere as linhas JSON descritas em ARQUITETURA.md. Encaminhe a saída ao bridge, ou use um servidor WebSocket local que respeite o mesmo formato. Selecione DepthCamera. A integração específica com Orbbec ainda precisa ser implementada e validada no equipamento.

## Áudio e difusão

1. Comece com as caixas atenuadas. Configure a interface no sistema antes de iniciar áudio. Em Audio routing, confira o dispositivo, o número de canais e a frequência de amostragem. A API limita o destino a [maxChannelCount](https://developer.mozilla.org/en-US/docs/Web/API/AudioDestinationNode). O valor exposto depende do sistema, navegador e dispositivo. A seleção pelo navegador depende de suporte a setSinkId e permissões.
2. Se houver pelo menos quatro canais disponíveis, ative 4 canais discretos. Atribua uma saída física única a cada caixa. Isolar saída deixa passar o próprio drone em um canal. Confirme fisicamente cada caixa e desative o solo ao terminar. Se o teste não corresponder ao mapa, interrompa e revise o driver e a configuração do sistema.
3. Ajuste ganhos individuais com instrumento de medição no espaço. A compensação em ms retarda a saída mais próxima para alinhar chegadas em um ponto de referência. Use apenas quando necessário. O medidor do app opera em dBFS. Ele não mede pressão acústica. Defina limites físicos e supervisão com o responsável técnico do local.
4. Acoustics inicia com IR sintética, RT60 de 2,4 s, pré-delay de 25 ms e mistura de 25%. Uma IR importada substitui o cálculo sintético e mantém suas próprias reflexões e decaimento. Use Bypass quando a sala física oferecer o resultado desejado.

### Alternativa nativa experimental

Se o navegador oferecer só estéreo, selecione como destino um dispositivo virtual de loopback dedicado, por exemplo BlackHole 2ch instalado separadamente no macOS. Encaminhe apenas o áudio da obra. Evite realimentação. Em Installation, mantenha a saída do navegador em estéreo, sem solo, com ganhos individuais em 1 e compensações em zero. Prepare uma cópia do JSON para o roteador com os quatro objetos outputs, seus canais, níveis e compensações. Não inclua duas vezes o ajuste de percurso.

```sh
python3 -m venv .local/audio
.local/audio/bin/python -m pip install numpy sounddevice
.local/audio/bin/python -m sounddevice
.local/audio/bin/python native_router.py nenhum.json 2 5 --rate 48000
```

Substitua 2 e 5 pelos índices de entrada do loopback e saída da interface. O script usa PortAudio, requer dispositivos compatíveis na mesma taxa e distribui o canal esquerdo do sinal coletivo. Pressione Enter para parar. Ajustes no JSON entram após reiniciar. Confira os quatro canais separadamente com os demais níveis em zero. Valide sincronismo, latência e estabilidade dos clocks antes da abertura.

## Rotina de exposição

- Faça o ensaio desconectado da internet. Impeça suspensão no sistema. O app solicita Screen Wake Lock em Installation quando permitido. Mantenha a janela controladora visível e em primeiro plano no laptop. Desative notificações do sistema e confirme a alimentação dos equipamentos.
- Inicie os auxiliares, carregue a configuração, ligue o áudio em nível baixo, conecte o tracking, selecione controle corporal e confira a fundamental na sala vazia. Confira um visitante e depois vários. Verifique que não há solo nem preset residual.
- Abra Projection, transfira a janela ao projetor e clique na curva para tela cheia. Confira ausência de interface. Oculte os painéis técnicos na estação de operação conforme necessário.
- Monitore Settings, Tracking e Audio routing. Verifique idade dos quadros, confiança, canais, estado running, pico e RMS. Uma perda de tracking deve fazer a onda retornar ao estado puro. Se necessário reaplique a fonte. Na perda de áudio, silencie fisicamente antes de reconfigurar o dispositivo.
- Em emergência, use Panic e o corte físico independente. Ao encerrar, silencie a saída, desligue as caixas, salve o projeto, feche as janelas e interrompa os serviços locais.
