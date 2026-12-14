# Validação e limitações

## Verificações executadas

- Build de produção com verificação TypeScript e Vite. O módulo Three.js produziu um aviso de tamanho, aproximadamente 505 kB antes da compressão.
- Dezoito testes Vitest. Cobrem frequências, soma, confiança, formas, articulações, saturação do acumulador, energia, retorno a H1, estabilidade matemática, limitador real com buffers sintéticos, banco de áudio com nós simulados, panic, IndexedDB em memória, fusão, perda e reconexão simulada, sincronização por BroadcastChannel, navegação por teclado e raycast do Three.js com WebGL substituído e dimensões SVG/PDF.
- Oito horas de iterações matemáticas em tempo acelerado com alvo constante. O ensaio não mede estabilidade térmica, consumo de memória ou áudio em tempo real.
- Compilação do auxiliar Vision em macOS arm64. Verificação de sintaxe do roteador Python e do bridge. Inspeção visual de curvas calculadas de PURE, MAJOR e EXTENDED em uma renderização auxiliar.

## Bloqueios no ambiente de desenvolvimento

- O sandbox recusou a abertura de portas locais. Chromium headless encerrou com SIGTRAP e Chrome com SIGABRT antes da navegação no Playwright. O roteiro E2E está disponível. Permanecem pendentes screenshots reais, inspeção de console WebGL, escuta e verificação das janelas em navegador real.
- O acesso de rede do processo local falhou na resolução DNS. A instalação usou dependências locais. O modelo das mãos não foi baixado neste ambiente. A ativação manual da câmera e o início automático do áudio usam simulações nos testes de interface. O download é uma etapa separada em máquina com internet. O auxiliar Vision oferece um caminho alternativo no macOS.
- Nenhuma câmera, interface, caixa, tela secundária ou sala física foi validada. O roteador Python é experimental. O SDK da câmera de profundidade e a integração com seu modelo comercial estão fora do bridge genérico.

## Pontos de atenção

A fusão por proximidade pode trocar identidades durante cruzamentos ou oclusões. A transformação de escala e yaw não corrige inclinações complexas, distorção de lente ou perspectiva monocular. Faça retificação e conversão para metros no adaptador de profundidade. A inferência MediaPipe ocorre no thread da interface. Meça o desempenho no laptop de exposição. A estimativa de recursos do painel corresponde ao ciclo de controle.

O modelo corporal é esquemático. O volume retangular e o plano usam o mesmo cálculo com profundidade ajustável. A simulação binaural não é modelada. A resposta sintética é uma aproximação e pode variar entre inicializações. A escolha de dispositivo, permissões e disponibilidade de múltiplos canais precisam de conferência a cada montagem. O limite digital não garante nível físico seguro.

Antes de abrir ao público, execute o E2E, revise os PNGs e faça ensaio contínuo de duração igual à jornada de exposição. Verifique perda e retorno de sensores, limites acústicos, desligamento de emergência, recuperação após suspensão e integridade da projeção com o projetor definitivo.
