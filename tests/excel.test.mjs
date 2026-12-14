import test from 'node:test'
import assert from 'node:assert/strict'
import {zip,unzip} from '../zip.mjs'
import {template,readExcel,mergeProducts,planImport} from '../excel.mjs'
import {forgetProducts} from '../model.mjs'
import {readFileSync} from 'node:fs'
import {deflateRawSync} from 'node:zlib'

test('สร้างและอ่านแม่แบบ',async()=>{
  const files=await unzip(await template().arrayBuffer())
  assert.match(new TextDecoder().decode(files.get('xl/worksheets/sheet1.xml')),/<sheetFormatPr defaultRowHeight="65" customHeight="1"/)
  assert.deepEqual(await readExcel(await template().arrayBuffer()),{items:[],warnings:[]})
})
test('ไม่นับแถวว่างที่จัดรูปแบบไว้ในเพดาน 1,000 แถว',async()=>{
  const path='xl/worksheets/sheet1.xml'
  const sheet=new TextDecoder().decode((await unzip(await template().arrayBuffer())).get(path))
  const blank='<row ht="65"><c s="1"/></row>'.repeat(1100)
  const row='<row><c><v>ปลา</v></c><c><v>ตลาด</v></c></row>'
  const read=async n=>readExcel(await zip({[path]:sheet.replace('</sheetData>',blank+row.repeat(n)+'</sheetData>')}).arrayBuffer())
  const {items}=await read(1000)
  assert.equal(items.length,1000)
  assert.equal(items[0].row,1102)
  await assert.rejects(read(1001),/1,000/)
})
test('บันทึก Excel ล้างเฉพาะตัวอย่าง ไม่สืบทอดรูปหรือประวัติเมื่อชื่อซ้ำ',()=>{
  const sample={id:'a',name:'ปลา',shop:'ตลาด',sample:true,photo:'demo'}
  const edited={id:'b',name:'ส้ม',shop:'สวน',sample:false,photo:'real'}
  const state={cart:{},last:{},history:{}}
  for(const list of Object.values(state)) Object.assign(list,{a:1,b:2,c:3})
  const {changes,remove}=planImport([sample,edited,{id:'c',sample:true}],[{name:'ปลา',shop:'ตลาด'},{name:'ส้ม',shop:'สวน'}])
  assert.deepEqual(remove,['a','c'])
  assert.notEqual(changes[0].id,'a')
  assert.equal(changes[0].photo,undefined)
  assert.equal(changes[1].id,'b')
  assert.equal(changes[1].photo,'real')
  assert.equal(state.cart.a,1)
  forgetProducts(state,remove)
  for(const list of Object.values(state)) assert.deepEqual(list,{b:2})
})
test('จับคู่รูป over cells ตามแถว และอ่าน shared/inline สลับคอลัมน์',async()=>{
  const image=new Uint8Array(readFileSync(new URL('../icon-192.png',import.meta.url)))
  const entries={
    'xl/sharedStrings.xml':'<sst><si><t>ร้านที่จะซื้อ</t></si><si><r><t>ชื่อ</t></r><r><t>สินค้า</t></r></si></sst>',
    'xl/worksheets/sheet1.xml':`<worksheet xmlns:r="r"><sheetData>
      <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>รูปภาพ</t></is></c><c r="D1" t="inlineStr"><is><t>หน่วย</t></is></c></row>
      <row r="3"><c r="A3" t="inlineStr"><is><t>สวน</t></is></c><c r="B3" t="inlineStr"><is><t>&lt;ส้ม&gt;</t></is></c><c r="C3"/><c r="D3" t="inlineStr"><is><t>กก.</t></is></c></row>
      <row r="4"><c r="A4" vm="1"><v>4</v></c></row>
      </sheetData><drawing r:id="d"/></worksheet>`,
    'xl/worksheets/_rels/sheet1.xml.rels':'<Relationships><Relationship Id="d" Target="../drawings/drawing1.xml"/></Relationships>',
    'xl/drawings/drawing1.xml':'<xdr:wsDr xmlns:xdr="x" xmlns:r="r" xmlns:a="a"><xdr:twoCellAnchor><xdr:from><xdr:row>2</xdr:row></xdr:from><a:blip r:embed="i"/></xdr:twoCellAnchor></xdr:wsDr>',
    'xl/drawings/_rels/drawing1.xml.rels':'<Relationships><Relationship Id="i" Target="../media/test.png"/></Relationships>',
    'xl/media/test.png':image
  }
  const {items,warnings}=await readExcel(await zip(entries).arrayBuffer())
  assert.deepEqual(items,[{row:3,shop:'สวน',name:'<ส้ม>',cat:'อื่นๆ',step:0.5,unit:'กิโลกรัม',image}])
  assert.match(warnings.join(),/Place over Cells.*แถว 4/)
  const old={...items[0],id:'a',photo:'old'}
  assert.equal(mergeProducts([old],items)[0].photo,'old')
  const drawing='xl/drawings/drawing1.xml'
  const anchor=n=>'<xdr:oneCellAnchor><xdr:from><xdr:row>'+n+'</xdr:row></xdr:from><a:blip r:embed="i"/></xdr:oneCellAnchor>'
  entries[drawing]=entries[drawing].replace('</xdr:wsDr>',anchor(2)+'</xdr:wsDr>')
  const duplicate=await readExcel(await zip(entries).arrayBuffer())
  assert.match(duplicate.warnings.join(),/แถว 3.*หลายรูป.*มุมบนซ้าย.*ช่อง/)
  entries[drawing]=entries[drawing].replace('</xdr:wsDr>',Array.from({length:999},(_,i)=>anchor(i+4)).join('')+'</xdr:wsDr>')
  await assert.rejects(readExcel(await zip(entries).arrayBuffer()),/1,000/)
})
test('deflate raw และจำกัดขนาดก่อนแตกไฟล์',async()=>{
  const raw='abc'.repeat(500)
  const source=Buffer.from(await zip({a:raw}).arrayBuffer())
  const deflated=deflateRawSync(raw)
  const data=Buffer.concat([source.subarray(0,31),deflated,source.subarray(1531)])
  const central=31+deflated.length
  data.writeUInt16LE(8,8)
  data.writeUInt16LE(8,central+10)
  data.writeUInt32LE(deflated.length,18)
  data.writeUInt32LE(deflated.length,central+20)
  data.writeUInt32LE(central,data.length-6)
  const buffer=()=>data.buffer.slice(data.byteOffset,data.byteOffset+data.length)
  assert.equal(new TextDecoder().decode((await unzip(buffer())).get('a')),raw)
  data.writeUInt32LE(13*1024*1024,central+24)
  await assert.rejects(unzip(buffer()),/12 MB/)
})
