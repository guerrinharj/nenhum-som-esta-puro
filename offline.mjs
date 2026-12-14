import { rmSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
for (const file of ['pose.task', 'pose.task.ipynb'])
  rmSync('dist/' + file, { force: true })
writeFileSync(
  'dist/offline.json',
  JSON.stringify([
    ...(existsSync('dist/hand.task') ? ['hand.task'] : []),
    'offline.json',
    'guard.js',
    'index.html',
    ...readdirSync('dist/assets').map((f) => 'assets/' + f),
  ]),
)
