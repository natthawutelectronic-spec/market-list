import test from 'node:test'
import assert from 'node:assert/strict'
import {fullUnit,defaultStep,restore,order,printed,change,daysAgo,hash} from '../model.mjs'

const products=[{id:'a',name:'ปลา',shop:'ตลาด',unit:'กก.',step:0.5},{id:'b',name:'ส้ม',shop:'สวน',unit:'ชิ้น',step:1}]
const now=new Date(2026,11,14)
test('หน่วยและตะกร้าทศนิยม',()=>{
  assert.deepEqual(['กก.','ก.','ล.','มล.',''].map(fullUnit),['กิโลกรัม','กรัม','ลิตร','มิลลิลิตร','ชิ้น'])
  assert.equal(defaultStep('กิโลกรัม'),0.5)
  const cart={}
  for(const n of [1,1,-1]) change(cart,products[0],n)
  assert.equal(cart.a.qty,0.5)
  change(cart,products[0],-1)
  assert.deepEqual(cart,{})
})
test('ข้อมูลเสียไม่ทำให้เปิดไม่ได้',()=>{
  for(const raw of ['{','null','{"cart":{"a":null},"runs":[null],"history":{"b":42}}']){
    assert.deepEqual(restore(raw),restore())
  }
})
test('สำเนาร้านเดิมไม่เพิ่มประวัติ แม้ย้อนกลับไปพิมพ์รายการเก่า',async()=>{
  const s=restore()
  for(const p of products) change(s.cart,p,1)
  const first=order(s,products,now)
  assert.match(first.slips[0].title,/วันจันทร์ ที่ 14 ธันวาคม$/)
  assert.equal(first.buyer,'')
  assert.equal(s.runs.length,0)
  printed(s,first)
  s.cart.a.note='ตัวเล็ก'
  const second=order(s,products,now)
  assert.deepEqual(second.slips.map(r=>r.number),[2,1])
  printed(s,second)
  assert.equal(s.history.b.count,1)
  assert.equal(s.last.a.note,'ตัวเล็ก')
  s.cart.a.note=''
  const copy=order(s,products,now)
  assert.equal(copy.slips[0].number,1)
  printed(s,copy)
  assert.equal(s.history.a.count,2)
  assert.equal(await hash(copy.content),await hash(first.content))
  assert.notEqual(await hash(copy.content),await hash(second.content))
  s.settings.name='ตัวอย่าง'
  assert.notEqual(order(s,products,now).content,copy.content)
  const tomorrow=new Date(2026,11,15)
  assert.equal(daysAgo(s.history.a.date,tomorrow),1)
  assert.equal(order(s,products,tomorrow).slips[0].number,1)
})
