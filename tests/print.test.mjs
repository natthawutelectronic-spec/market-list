import test from 'node:test'
import assert from 'node:assert/strict'
import {layout,wrap} from '../layout.mjs'
import {pdf} from '../pdf.mjs'
import {render,attachment} from '../render.mjs'

const slip=n=>({title:'ร้าน',items:Array.from({length:n},()=>({name:'ของ',qty:1,unit:'กำ',note:''}))})
const pages=(...sizes)=>layout({buyer:'',slips:sizes.map(slip)},s=>s.length*2)
test('ขั้นต่ำ 99 mm กึ่งกลาง และใบรวม',()=>{
  const [page]=pages(1,1)
  assert.equal(page.length,3)
  assert.ok(page[2].summary)
  for(const b of page){
    assert.equal(b.height,99)
    assert.equal(b.y-b.top,(99-b.contentHeight)/2)
  }
  assert.equal(pages(1)[0].length,1)
})
test('สามรายการพร้อมผู้ซื้อและหมายเหตุยังวางได้สามใบต่อหน้า',()=>{
  const shop=slip(3)
  for(const item of shop.items) item.note='คัดสด'
  const [page]=layout({buyer:'ผู้ซื้อ ทอง',slips:[shop,shop]},s=>s.length*2)
  assert.deepEqual(page.map(b=>b.height),[99,99,99])
  assert.equal(page[0].rows[0].h,16)
  assert.equal(pages(3)[0][0].rows[0].h,9)
})
test('เส้นฉีกใต้ทุกใบยกเว้นก้น A4 และขนาดอักษรในช่อง',t=>{
  const cuts=[],drawn=[]
  const ctx={measureText(s){return {width:s.length*20}},
    fillText(s,x,y,max){drawn.push({s,x,y,max,font:this.font})},
    moveTo(x,y){cuts.push(y/8)},lineTo(){},fillRect(){},strokeRect(){},beginPath(){},setLineDash(){},stroke(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx,toDataURL(){}})}
  t.after(()=>{delete globalThis.document})
  const shop=slip(1)
  shop.items[0].note='สด'
  render({buyer:'ผู้ซื้อ',slips:[shop]})
  assert.deepEqual(cuts,[99])
  assert.equal(drawn.find(d=>d.s==='✂').y/8,101)
  const font=s=>drawn.find(d=>d.s===s).font
  assert.match(font('ร้าน'),/^bold 48px/)
  for(const s of ['ติ๊ก','สินค้า','จำนวน','หน่วยละ','รวมเงิน','(บาท)']) assert.match(font(s),/^bold 38\.4px/)
  for(const s of ['ผู้ซื้อ','ของ','สด','1 กำ']) assert.match(font(s),/^40px/)
  assert.equal((drawn.find(d=>d.s==='สด').y-drawn.find(d=>d.s==='ของ').y)/8,7)
  cuts.length=drawn.length=0
  render({buyer:'',slips:[shop,shop,shop,shop]})
  assert.deepEqual(cuts,[99,198,99,198])
  assert.equal(drawn.filter(d=>d.s==='✂').length,4)
})
test('ขึ้นหน้าใหม่ทั้งใบเมื่อวางได้ และแบ่งใบยาวพร้อมหัวซ้ำ',()=>{
  assert.equal(pages(1,22)[1][0].rows.length,22)
  const all=pages(80)
  assert.ok(all.length>=3)
  assert.equal(all.flat().reduce((n,b)=>n+b.rows.length,0),80)
  for(const page of all){
    assert.deepEqual(page[0].title,['ร้าน'])
    assert.ok(page.at(-1).top+page.at(-1).height<=297)
  }
})
test('ตัดตามคำไทยและแยกเฉพาะคำที่ยาวเกินช่องตาม grapheme',()=>{
  const measure=s=>s.length
  assert.deepEqual(wrap('ของสำหรับเด็ก',8,4,measure),['ของ','สำหรับ','เด็ก'])
  assert.deepEqual(wrap('ของ สำหรับ',7,4,measure),['ของ','สำหรับ'])
  assert.deepEqual(wrap('กุ้งกุ้ง',3,4,measure),['กุ้','ง','กุ้','ง'])
})
test('PDF สองหน้า A4 และ xref ตรงกับตำแหน่งไบต์',async()=>{
  const image={width:10,height:10,bytes:Uint8Array.of(255,216,255,217)}
  const doc=Buffer.from(await pdf([image,image]).arrayBuffer()).toString('latin1')
  assert.equal(doc.match(/MediaBox \[0 0 595.28 841.89\]/g).length,2)
  assert.match(doc,/\/Count 2/)
  const offset=Number(doc.match(/startxref\n(\d+)/)[1])
  assert.equal(doc.slice(offset,offset+4),'xref')
  doc.slice(offset).split('\n').slice(3,11).forEach((line,i)=>{
    assert.ok(doc.slice(Number(line.slice(0,10))).startsWith((i+1)+' 0 obj'))
  })
})

test('300 รายการ หัวซ้ำและข้อความไทยยาวอยู่ในขอบกระดาษ',()=>{
  const shop=slip(300)
  shop.title='ร้านขายของชำ'.repeat(10)
  shop.items[0].note='เลือกกุ้งตัวใหญ่'.repeat(12)
  const pages=layout({buyer:'ผู้ซื้อ: '+'ชื่อ'.repeat(20),slips:[shop]},s=>s.length*2)
  assert.equal(pages.flat().reduce((n,b)=>n+b.rows.length,0),300)
  assert.ok(pages[0][0].rows[0].a.length>2)
  for(const page of pages){
    for(const b of page){
      assert.ok(b.y>=5&&b.y+b.contentHeight<=292)
      assert.equal(b.title.join(''),shop.title)
      assert.ok(b.title.every(line=>line.length*2<=192))
    }
  }
})
test('ตัววาดใช้ภาพ A4 เดียวกันสำหรับตัวอย่างและ PDF',async t=>{
  const text=[]
  const ctx={measureText:s=>({width:s.length*14}),fillText:s=>text.push(s),
    fillRect(){},strokeRect(){},setLineDash(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}}
  const canvas={getContext:()=>ctx,toDataURL(type){
    assert.equal(type,'image/jpeg')
    assert.deepEqual([this.width,this.height],[1680,2376])
    return 'data:image/jpeg;base64,/9j/2Q=='
  }}
  globalThis.document={createElement:()=>canvas}
  globalThis.FileReader=class{
    async readAsDataURL(blob){
      this.result='data:application/pdf;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64')
      this.onload()
    }
  }
  t.after(()=>{delete globalThis.document;delete globalThis.FileReader})
  const first=slip(1)
  first.items[0].note='ไม่เอาถุง'
  const images=render({buyer:'',slips:[first,slip(1)]})
  assert.equal(images.length,1)
  assert.ok(text.includes('ไม่เอาถุง')&&text.includes('รวมเงินทุกร้าน (บาท)')&&text.includes('✂'))
  assert.ok(Buffer.from(await attachment(images),'base64').includes(Buffer.from([255,216,255,217])))
})
