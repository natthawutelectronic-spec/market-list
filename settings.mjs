import {el,button,img,field,panel,screen,dialog} from './ui.mjs'
import {resize,save} from './storage.mjs'
import {fileLimit} from './zip.mjs'
import {template,readExcel,planImport} from './excel.mjs'
import {fullUnit} from './model.mjs'

export async function send({url,key},payload){
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)||!key)
    throw Error('ตั้งค่า URL เว็บแอปที่ลงท้าย /exec และรหัสลับก่อน')
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),45000)
  let result
  try{
    const response=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain'},
      body:JSON.stringify({...payload,key}),signal:controller.signal,credentials:'omit'})
    result=await response.json()
    if(typeof result?.ok!=='boolean') throw Error()
  }catch{
    throw Error(payload.test?'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตและ URL':
      'ไม่แน่ใจว่าส่งสำเร็จ กรุณาดูเครื่องพิมพ์ก่อน กดส่งปริ้นใหม่ได้ ระบบตรวจรายการซ้ำให้')
  }finally{clearTimeout(timer)}
  if(!result.ok) throw Error(result.error||'ส่งไม่สำเร็จ')
  return result
}

function download(){
  const link=el('a')
  link.href=URL.createObjectURL(template())
  link.download='market-list.xlsx'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
export function settings(state,products,update){
  const home=()=>{
    screen('ตั้งค่า')
    const {name,tel,url,key}=state.settings
    const buyer=field('ชื่อผู้ซื้อ',name),phone=field('เบอร์โทรศัพท์',tel,'tel')
    const endpoint=field('URL ของ Apps Script',url,'url',500),secret=field('รหัสลับ',key,'password',500)
    const values=()=>({name:buyer.value,tel:phone.value,url:endpoint.value,key:secret.value})
    const persist=()=>{state.settings=values();save(state);dialog.close()}
    const status=el('p')
    const test=button('ทดสอบการเชื่อมต่อ',async()=>{
      test.disabled=true
      status.textContent='กำลังทดสอบ…'
      try{await send(values(),{test:true});status.textContent='เชื่อมต่อสำเร็จ ยังไม่ได้ส่งปริ้น กดบันทึกเพื่อใช้ค่านี้'}
      catch(e){status.textContent=e.message}
      finally{test.disabled=false}
    })
    panel.append(el('h3','ข้อมูลผู้ซื้อ (เว้นว่างได้)'),buyer.label,phone.label,button('บันทึก',persist,'primary'),
      el('h3','สินค้า'),button('นำเข้า Excel',importer),button('ดาวน์โหลดไฟล์แม่แบบ .xlsx',download),
      button('จัดการสินค้า',manage),el('h3','ส่งปริ้นทางเมล'),endpoint.label,secret.label,test,status,button('บันทึก',persist,'primary'))
  }
  function manage(){
    screen('จัดการสินค้า',home)
    if(!products.length) panel.append(el('p','ยังไม่มีสินค้า'))
    for(const p of products) panel.append(button(p.name+' · '+p.shop,()=>edit(p)))
  }
  function edit(p){
    screen('แก้ไขสินค้า',manage)
    const name=field('ชื่อสินค้า',p.name),shop=field('ร้านที่จะซื้อ',p.shop),cat=field('หมวด',p.cat)
    const unit=field('หน่วย',p.unit),step=field('เพิ่มครั้งละ',p.step,'number')
    step.input.step='any'
    const photo=field('เปลี่ยนรูป','','file')
    photo.input.accept='image/*'
    if(p.photo) panel.append(img(p.photo))
    panel.append(name.label,shop.label,cat.label,unit.label,step.label,photo.label,
      button('บันทึก',async()=>{
        if(!name.value||!shop.value||!(+step.value>=0.000001&&+step.value<=999999)) throw Error('กรอกชื่อ ร้าน และจำนวนเพิ่มที่มากกว่า 0')
        if(products.some(x=>x!==p&&x.name===name.value&&x.shop===shop.value)) throw Error('ชื่อและร้านนี้มีอยู่แล้ว')
        const file=photo.input.files[0]
        await update([{...p,sample:false,name:name.value,shop:shop.value,cat:cat.value||'อื่นๆ',
          unit:fullUnit(unit.value),step:+step.value,photo:file?await resize(file):p.photo}])
      },'primary'),button('ลบสินค้า',async()=>{
        if(confirm('ลบสินค้า '+p.name+'?')) await update([],[p.id])
      }))
  }
  function importer(){
    screen('นำเข้า Excel',home)
    const file=field('เลือกไฟล์ .xlsx ไม่เกิน 32 MB','','file')
    file.input.accept='.xlsx'
    const status=el('p'),preview=el('div','','stack')
    panel.append(button('ดาวน์โหลดไฟล์แม่แบบ .xlsx',download),file.label,status,preview)
    file.input.onchange=async()=>{
      const source=file.input.files[0]
      preview.replaceChildren()
      if(!source) return
      file.input.disabled=true
      status.textContent='กำลังอ่านไฟล์…'
      try{
        if(source.size>fileLimit) throw Error('ไฟล์ใหญ่เกิน 32 MB')
        const {items,warnings}=await readExcel(await source.arrayBuffer())
        for(const item of items){
          if(item.image){
            status.textContent='ย่อรูปแถว '+item.row
            try{item.photo=await resize(new Blob([item.image]))}
            catch{warnings.push('แถว '+item.row+' อ่านรูปไม่ได้ ลองใช้ JPEG หรือ PNG')}
            delete item.image
          }
        }
        const {changes,remove}=planImport(products,items)
        const edits=changes.filter(p=>products.some(x=>x.id===p.id)).length
        status.textContent='ตัวอย่าง · เพิ่ม '+(changes.length-edits)+' รายการ · อัปเดต '+edits+' รายการ ชื่อและร้านซ้ำใช้แถวล่าสุด ถ้าไม่มีรูปใหม่จะคงรูปเดิม'
        for(const w of warnings) preview.append(el('p',w,'error'))
        for(const p of changes){
          const row=el('div',[p.name,p.shop,p.cat,p.step+' '+p.unit].join(' · '),'row')
          if(p.photo) row.prepend(img(p.photo))
          preview.append(row)
        }
        if(changes.length) preview.append(button('บันทึกสินค้า',()=>update(changes,remove),'primary'))
      }catch(e){status.textContent=e instanceof TypeError||e instanceof RangeError?'อ่าน .xlsx ไม่ได้ ตรวจไฟล์และใช้เบราว์เซอร์รุ่นล่าสุด':e.message}
      finally{file.input.disabled=false}
    }
  }
  return {home,importer}
}
