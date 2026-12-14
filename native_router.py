"""Distribute one post-limiter loopback channel to a four-channel interface."""
import argparse
import json
from pathlib import Path
import numpy as np
import sounddevice as sd

parser = argparse.ArgumentParser()
parser.add_argument('project', type=Path)
parser.add_argument('loopback', type=int)
parser.add_argument('interface', type=int)
parser.add_argument('--rate', type=int, default=48000)
args = parser.parse_args()
outputs = json.loads(args.project.read_text())['outputs']
if sorted(o['channel'] for o in outputs) != [1, 2, 3, 4] or args.interface == args.loopback:
    raise ValueError('Verifique dispositivos e canais')
block = 512
routes = []
for out in outputs:
    if not (0 <= out['level'] <= 1 and 0 <= out['ms'] <= 200):
        raise ValueError('Nível ou compensação inválidos')
    offset = round(args.rate * out['ms'] / 1000)
    routes.append((out['channel']-1, out['level'], offset, np.zeros(block+offset, dtype='float32')))

def callback(source, target, count, time, status):
    target.fill(0)
    if count != block or status:
        for _, _, _, buf in routes:
            buf.fill(0)
        return
    for channel, gain, offset, buf in routes:
        buf[offset:] = source[:, 0]
        np.multiply(buf[:count], gain, out=target[:, channel])
        buf[:offset] = buf[count:]
    np.clip(target, -.8, .8, out=target)

with sd.Stream(device=(args.loopback, args.interface), channels=(1,4),
               samplerate=args.rate, blocksize=block, dtype='float32', callback=callback):
    input('Roteamento ativo. Pressione Enter para parar.\n')
