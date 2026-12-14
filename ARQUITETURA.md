# Arquitetura

## Estado e fluxo

O controlador em main.ts mantém um projeto, um Engine e o vetor compartilhado de amplitudes. A interface usa DOM, TypeScript, Three.js e Vite. A persistência usa IndexedDB, com gravação após 230 ms sem alteração. O modo ativo, corpos, IDs, movimento, solo, mute e preset em escuta são transitórios. As definições dos presets ficam no JSON.

A cada 25 ms, main.ts lê os corpos, agrega as contribuições e suaviza os coeficientes. A renderização WebGL usa requestAnimationFrame, limitada a aproximadamente 30 FPS em Installation. O relógio de áudio pertence ao AudioContext. Um atraso da interface conserva os últimos ganhos aplicados. O diagnóstico de cálculo mostra a fração do tempo de parede gasta no ciclo de controle. Não mede GPU, inferência ou CPU do processador de áudio.

## Campos

A origem fica no centro do piso. X cresce para a direita de quem olha para a projeção, Y para cima, Z em direção ao fundo da sala. A tela está em Z negativo. Todas as posições estão em metros. O editor permite mover cada campo pelo centro XYZ. Se alterar a superfície de referência, ajuste também a posição. A mudança da dimensão de uma sala reescala as posições no eixo correspondente. Confira raios, dimensões e calibração depois de redimensionar.

Uma esfera usa distância radial dividida pelo raio. Cilindros usam o maior valor entre distância radial normalizada e profundidade relativa. Caixas e planos são prismas com largura, comprimento e profundidade, orientados pela superfície. Para um plano, reduza a profundidade. O volume parte da superfície no sentido do interior. As esferas se estendem nos dois sentidos.

Cada lado do corpo contribui com intensidade máxima multiplicada pela confiança e por (1 − distância normalizada) elevado ao expoente da curva, com distância limitada de 0 a 1. Braços usam o maior valor entre cotovelo e mão do mesmo lado. As duas mãos ou os dois pés somam. O monitor por pessoa indica o valor bruto antes do teto coletivo e da suavização. Cada campo possui uma ordem fixa de H2 a H32, com posição e resposta independentes.

## Sinal

O banco em audio.ts agenda 32 senos no mesmo instante. O vetor inicial é [1, 0, …]. A suavização exponencial usa attack ou release mais smooth. O valor se fixa exatamente no alvo quando a diferença cai abaixo de 0,00005. Presets substituem o alvo corporal e preservam H1. A normalização multiplica o vetor por 0,7 dividido pela norma euclidiana. A automação dos ganhos interpola a aproximação no relógio de áudio. Componentes em Nyquist ou acima têm ganho zero. Para ampliar o banco, estenda a geração dos campos, os presets, a validação, o banco e as barras em conjunto.

O sinal alimenta percursos seco e convoluído, master, AudioWorklet de proteção e rotas de saída. O limiter em public/guard.js reduz ganho por amostra e recupera lentamente. O medidor mostra pico e RMS digitais pós-limiter, antes dos ajustes individuais. CLIP indica que a entrada do limiter atingiu fundo de escala. A compensação fixa de percurso só serve para alinhar saídas. A simulação aproxima lateralidade por balanço estéreo. O bypass retira a contribuição da convolução.

## Projeção

core.ts calcula três ciclos com tabela de senos em fase zero e normaliza pelo maior módulo. A tela da sala e a janela independente usam draw. O canal local nenhum-spectrum transmite o vetor, largura e espessura quando mudam. A janela solicita um quadro inicial e redesenha ao redimensionar. A página ?projection termina a inicialização antes da criação do controlador ou do motor.

## Tracking

Virtual deriva poses do modelo articulado. Mock gera um corpo sintético. Recorded faz um loop de um array JSON de quadros a 20 Hz. Webcam usa MediaPipe no dispositivo. DepthCamera e WebSocket recebem quadros de um processo local. O bridge lê um objeto JSON por linha na entrada padrão e publica em ws://127.0.0.1:8765. Inicie com `node bridge.mjs` ou conecte o stdout do seu adaptador nativo a esse processo. O servidor aceita páginas HTTP de loopback.

Exemplo mínimo de quadro em metros, com timestamp Unix em milissegundos e confiança entre zero e um na quarta posição de cada articulação

```json
{"camera":"0","timestamp":1797220800000,"people":[{"id":7,"joints":{"leftHand":[-0.4,2.1,0,0.95]}}]}
```

Envie leftHand e/ou rightHand. Outras articulações são descartadas na entrada de tracking. Use um identificador estável dentro de cada câmera. A fusão também aceita detecções sem ID. Transmita quadros vazios ao perder todas as mãos. Cada câmera tem escala, rotação no plano XZ e translação XYZ. A posição de montagem e a abertura desenhadas na planta são metadados independentes da transformação. Cadastre as câmeras na ordem 0, 1, 2, etc.

A fusão associa mãos por proximidade e identidade local, impede duas detecções da mesma câmera no mesmo trilho por quadro e escolhe a observação de maior confiança por articulação. Após 250 ms sem atualização, a confiança cai até zero em mais 1,05 s. O release espectral continua depois disso. WebSocket tenta reconectar a cada 1,2 s. Imagens de webcam ficam em memória durante o processamento.
