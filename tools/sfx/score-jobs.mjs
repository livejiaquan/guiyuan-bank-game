// 產生 score.py 用的工作清單：舊的合成音和新的錄音各一筆。node tools/sfx/score-jobs.mjs 合成音資料夾 輸出.json [音效名...]
import fs from 'node:fs'
import { SFX_NAMES } from '../sfx-names.js'
import { BANK } from '../../src/audio/samples/bank.js'
import { FUN } from '../../src/audio/samples/fun.js'
const [dir, out, ...only] = process.argv.slice(2), jobs = [], root = new URL('../../public/sfx/', import.meta.url).pathname
for (const [name, spec] of Object.entries({ ...BANK, ...FUN })) {
  const desc = SFX_NAMES[name]?.[2]
  if (!desc || (only.length && !only.includes(name))) continue
  jobs.push({ id: `old:${name}`, file: `${dir}/${name}.wav`, desc }, ...spec.files.map(f => ({ id: f, file: `${root}${f}.mp3`, desc })))
}
fs.writeFileSync(out, JSON.stringify(jobs))
