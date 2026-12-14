import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('แนวตั้ง 360px วางสองคอลัมน์และปุ่มกว้างอย่างน้อย 56px',()=>{
  const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
  const portrait=css.split('@media (orientation:portrait) and (max-width:599px)')[1]
  const [,min,gap]=portrait.match(/:root\{--col:max\((\d+)px,calc\(\(100% - (\d+)px\)\/2\)\)/).map(Number)
  const [,gridGap,padding]=css.match(/main\{[^}]*gap:(\d+)px;padding:0 (\d+)px/).map(Number)
  const [,border,inset]=css.match(/article,\.empty\{border:(\d+)px[^}]*padding:(\d+)px/).map(Number)
  const stepGap=Number(css.match(/\.step\{gap:(\d+)px/)[1])
  const column=(360-2*padding-gridGap)/2
  assert.equal(gap,gridGap)
  assert.ok(column>=min)
  assert.ok((column-2*(border+inset)-stepGap)/2>=56)
  assert.match(css,/\.step button\{[^}]*min-width:56px/)
})
