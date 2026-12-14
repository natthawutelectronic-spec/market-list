import {load,save,catalog} from './storage.mjs'
import {change,daysAgo,defaultStep,groups,order,printed,hash,day,forgetProducts} from './model.mjs'
import {el,$,button,img,field,screen,dialog,panel} from './ui.mjs'
import {settings,send} from './settings.mjs'
import {render,attachment} from './render.mjs'

const state=load()
let products=[],category=null,undo=null,cartOpen=false,busy=false
const cards=new Map()
const config=()=>settings(state,products,update)
function size(){
  document.documentElement.classList.toggle('big',state.big)
  $('#size').textContent=state.big?'ก ปกติ':'ก ใหญ่ขึ้น'
}
$('#size').onclick=()=>{state.big=!state.big;size();save(state)}
$('#config').onclick=()=>config().home()
$('#search').oninput=grid
$('#cart').onclick=()=>{
  screen('ตะกร้า')
  cartOpen=true
  panel.firstChild.textContent='← เลือกของต่อ'
  panel.append(el('div','','stack'),button('ปริ้นรายการ',preview,'primary'))
  cart()
}
dialog.onclose=()=>{
  if(dialog.open) return
  if(cartOpen){cartOpen=false;cart()}
  panel.replaceChildren()
  $('#pages').replaceChildren()
}
dialog.oncancel=e=>{if(busy)e.preventDefault()}
document.querySelectorAll('.print').forEach(b=>b.onclick=preview)

async function update(items,remove=[]){
  products=await catalog(items,remove)
  if(remove.length){
    forgetProducts(state,remove)
    undo=null
  }
  for(const id of Object.keys(state.cart)) if(!products.some(p=>p.id===id)) delete state.cart[id]
  if(dialog.open) dialog.close()
  cartOpen=false
  category=null
  $('#search').value=''
  save(state)
  navigation()
  grid()
  cart()
}
function sample(){
  return update([
    ['ไข่ไก่','ร้านป้าแดง','ของสด','แผง','🥚'],['หมูสามชั้น','ร้านป้าแดง','ของสด','กิโลกรัม','🥩'],
    ['ผักบุ้ง','ร้านผักสด','ผัก','กำ','🥬'],['แครอท','ร้านผักสด','ผัก','กิโลกรัม','🥕'],
    ['ส้ม','ร้านผลไม้','ผลไม้','กิโลกรัม','🍊'],['กล้วยหอม','ร้านผลไม้','ผลไม้','หวี','🍌']
  ].map(([name,shop,cat,unit,icon])=>({id:crypto.randomUUID(),sample:true,name,shop,cat,unit,icon,step:defaultStep(unit)})))
}
function navigation(){
  const nav=$('nav')
  nav.replaceChildren()
  for(const cat of [null,...new Set(products.map(p=>p.cat))]){
    const b=button(cat??'ทั้งหมด',()=>{
      category=cat
      for(const item of nav.children) item.setAttribute('aria-pressed',String(item===b))
      grid()
    })
    b.setAttribute('aria-pressed',String(category===cat))
    nav.append(b)
  }
  if(!products.length) nav.replaceChildren()
}
function historyBar(parent,p){
  const h=state.history[p.id]
  if(!h) return
  const days=daysAgo(h.date)
  const when=days===0?'วันนี้':days===1?'เมื่อวาน':' '+days+' วันก่อน'
  const bar=button((days<=3?'⚠ ':'')+'ซื้อ'+when,()=>{
    if(confirm('ลบประวัติ '+p.name+'?')){
      delete state.history[p.id]
      save(state)
      refresh(p)
      cart()
    }
  },days<=3?'hist recent':'hist')
  bar.append(el('br'),h.qty+' '+h.unit)
  parent.append(bar)
}
function controls(p){
  const entry=state.cart[p.id]
  function adjust(n){
    change(state.cart,p,n)
    undo=null
    save(state)
    if(entry&&state.cart[p.id]){
      for(const amount of amounts.get(p.id)||[]) amount.textContent=quantity(p)
      const card=cards.get(p.id)
      if(card) card.querySelector('.step b').textContent=quantity(p)
    }else{
      refresh(p)
      cart()
    }
  }
  if(!entry) return button('+ ใส่ตะกร้า',()=>adjust(1),'primary add')
  const step=el('div','','step')
  const minus=button('−',()=>adjust(-1)),plus=button('+',()=>adjust(1),'primary')
  minus.setAttribute('aria-label','ลด '+p.name)
  plus.setAttribute('aria-label','เพิ่ม '+p.name)
  step.append(el('b',quantity(p)),minus,plus)
  return step
}
function refresh(p){
  const card=cards.get(p.id)
  if(!card) return
  card.classList.toggle('on',!!state.cart[p.id])
  card.querySelector('.hist')?.remove()
  card.lastChild.remove()
  historyBar(card,p)
  card.append(controls(p))
}
function grid(){
  const main=$('main')
  cards.clear()
  main.replaceChildren()
  if(!products.length){
    const empty=el('div','','empty')
    empty.append(el('h2','ยังไม่มีสินค้า'),button('นำเข้า Excel',()=>config().importer(),'primary'),
      button('ลองด้วยข้อมูลตัวอย่าง',sample))
    main.append(empty)
    return
  }
  const query=$('#search').value.trim().toLowerCase()
  const count=p=>state.history[p.id]?.count||0
  for(const p of [...products].sort((a,b)=>count(b)-count(a)||a.name.localeCompare(b.name,'th'))){
    if((category&&category!==p.cat)||!(p.name+p.shop).toLowerCase().includes(query)) continue
    const card=el('article')
    card.append(p.photo?img(p.photo,'pic'):el('div',p.icon||'🛍️','pic'),el('div',p.name,'name'),el('div',p.shop,'shop'),el('div'))
    cards.set(p.id,card)
    refresh(p)
    main.append(card)
  }
  if(!cards.size) main.append(el('p','ไม่พบสินค้า ลองคำอื่น'))
}
function replaceCart(next){
  state.cart=Object.fromEntries(products.filter(p=>next[p.id]).map(p=>[p.id,{...next[p.id]}]))
  save(state)
  products.forEach(refresh)
  cart()
}
const amounts=new Map()
const quantity=p=>state.cart[p.id].qty+' '+p.unit
function cart(){
  amounts.clear()
  $('#cart').textContent='ตะกร้า ('+Object.keys(state.cart).length+')'
  const shops=groups(products,state.cart)
  for(const target of [$('#side'),cartOpen&&panel.querySelector('.stack')].filter(Boolean)){
    target.replaceChildren()
    if(undo){
      const row=el('div','ล้างตะกร้าแล้ว','undo')
      row.append(button('เลิกทำ',()=>{const next=undo;undo=null;replaceCart(next)}))
      target.append(row)
    }
    if(!shops.length){
      target.append(el('p','ยังไม่มีของในตะกร้า'),button('ซื้อเหมือนครั้งก่อน',()=>{
        if(!products.some(p=>state.last[p.id])) throw Error('ยังไม่มีรายการที่เคยปริ้น')
        undo=null
        replaceCart(state.last)
      }))
      continue
    }
    for(const {shop,items} of shops){
      target.append(el('h3',shop))
      for(const item of items){
        const p=products.find(p=>p.id===item.id)
        const row=el('div',p.name,'row')
        historyBar(row,p)
        const note=field('หมายเหตุ (ถ้ามี)',item.note,'text',240)
        note.input.oninput=()=>{state.cart[p.id].note=note.input.value;save(state)}
        const step=controls(p)
        if(!amounts.has(p.id)) amounts.set(p.id,[])
        amounts.get(p.id).push(step.querySelector('b'))
        row.append(step)
        if(item.note) row.append(note.label)
        else{
          const toggle=button('+ หมายเหตุ',()=>{
            toggle.replaceWith(note.label)
            note.input.focus()
          },'note-toggle')
          row.append(toggle)
        }
        target.append(row)
      }
    }
    target.append(button('ล้างตะกร้า',()=>{undo=state.cart;replaceCart({})}))
  }
}
async function preview(){
  if(busy) return
  const fromCart=cartOpen
  cartOpen=false
  if(fromCart) cart()
  screen('ตัวอย่างใบปริ้น')
  const job=order(state,products)
  if(!job.slips.length){panel.append(el('p','ยังไม่มีของในตะกร้า กลับไปกด “ใส่ตะกร้า” ก่อน'));return}
  const back=panel.firstChild
  try{
    const images=render(job)
    const contentHash=await hash(job.content)
    if(!dialog.open||panel.firstChild!==back) return
    const pages=images.map(src=>img(src,'preview'))
    const status=el('p')
    status.setAttribute('role','status')
    const configured=state.settings.url&&state.settings.key
    const actions=el('div','','actions')
    const mail=button('ส่งปริ้น',()=>configured?submit(false):config().home(),'primary')
    const wifi=button('ปริ้น Wi-Fi',async()=>{
      if(day(new Date())!==job.date) return preview()
      await Promise.all(pages.map(p=>p.decode()))
      record()
      window.print()
    })
    const again=button('ส่งอีกครั้ง',()=>{if(confirm('ส่งอีกครั้งด้วยเลขครั้งเดิม?')) return submit(true)})
    actions.append(mail,wifi)
    panel.append(actions,status,again,...pages.map(p=>img(p.src,'preview')))
    $('#pages').replaceChildren(...pages)
    function record(){
      printed(state,job)
      save(state)
      grid()
      cart()
    }
    function controls(){
      const sent=state.sent?.hash===contentHash
      mail.disabled=busy||sent
      back.disabled=wifi.disabled=again.disabled=busy
      again.hidden=!sent||!configured
      if(sent) status.textContent='ส่งแล้ว '+new Date(state.sent.time).toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'})+' น. รอกระดาษออก'
      else if(!configured) status.textContent='ยังไม่ได้ตั้งค่าเมล กดส่งปริ้นเพื่อไปตั้งค่า หรือใช้ปริ้น Wi-Fi ได้เลย'
    }
    async function submit(force){
      if(busy) return
      if(day(new Date())!==job.date) return preview()
      busy=true
      controls()
      status.textContent='กำลังส่ง…'
      let error
      try{
        const result=await send(state.settings,{contentHash,pdfBase64:await attachment(images),force})
        state.sent={hash:contentHash,time:result.sentAt||new Date().toISOString()}
        record()
      }catch(e){error=e.message}
      finally{
        busy=false
        controls()
        if(error) status.textContent=error
      }
    }
    controls()
  }catch(e){panel.append(el('p',e.message,'error'))}
}
size()
update().catch(()=>{$('#warning').textContent='เปิดข้อมูลสินค้าไม่ได้ โปรดอนุญาตการเก็บข้อมูลในเครื่องแล้วเปิดใหม่'})
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{
  $('#warning').textContent='ยังไม่ได้บันทึกสำหรับใช้แบบออฟไลน์'
})
