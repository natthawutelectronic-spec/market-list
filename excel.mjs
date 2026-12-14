import {zip,unzip} from './zip.mjs'
import {fullUnit,defaultStep} from './model.mjs'

const headers=['ชื่อสินค้า','ร้านที่จะซื้อ','รูปภาพ','หมวด','หน่วย','เพิ่มครั้งละ']
const ns='http://schemas.openxmlformats.org/'
const sheetNS=ns+'spreadsheetml/2006/main',relNS=ns+'officeDocument/2006/relationships'
function relationship(type,target){
  return '<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+relNS+'/'+type+'" Target="'+target+'"/></Relationships>'
}
export function template(){
  const cells=headers.map((h,i)=>'<c r="'+String.fromCharCode(65+i)+'1" t="inlineStr"><is><t>'+h+'</t></is></c>').join('')
  return zip({
    '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels':relationship('officeDocument','xl/workbook.xml'),
    'xl/workbook.xml':'<workbook xmlns="'+sheetNS+'" xmlns:r="'+relNS+'"><sheets><sheet name="สินค้า" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':relationship('worksheet','worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheetNS+'"><sheetFormatPr defaultRowHeight="65" customHeight="1"/><cols><col min="1" max="6" width="24" customWidth="1"/></cols><sheetData><row r="1" ht="24" customHeight="1">'+cells+'</row></sheetData></worksheet>'
  })
}

// Read only the OOXML elements needed here. Never expand DTDs or external references.
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}
const decode=s=>s.replace(/&(amp|lt|gt|quot|apos|#x[\da-fA-F]+|#\d+);/g,(_,k)=>
  entities[k]??String.fromCodePoint(Number(k.slice(1).replace(/^x/,'0x'))))
function* elements(xml,tag){
  const name='(?:[\\w.-]+:)?'+tag
  const re=new RegExp('<'+name+'(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</'+name+'\\s*>)','g')
  for(const [,attrs,body=''] of xml.matchAll(re)){
    const attr=Object.create(null)
    for(const [,key,,value] of attrs.matchAll(/([\w.-]+)\s*=\s*(["'])(.*?)\2/g)) attr[key]=decode(value)
    yield {attr,body}
  }
}
const first=(xml,tag)=>elements(xml,tag).next().value
const strings=xml=>Array.from(elements(xml,'t'),t=>decode(t.body)).join('')
const pictureWarning='พบรูปแบบ Place in Cell กรุณาเปลี่ยนเป็น Place over Cells (วางรูปเหนือเซลล์)'
export async function readExcel(buffer){
  const files=await unzip(buffer)
  const xml=path=>new TextDecoder().decode(files.get(path)).replace(/<!--[\s\S]*?-->/g,'')
  function links(path){
    const folder=path.slice(0,path.lastIndexOf('/')+1)
    const result=new Map()
    for(const {attr:a} of elements(xml(folder+'_rels/'+path.slice(folder.length)+'.rels'),'Relationship')){
      if(a.TargetMode==='External'||!a.Target) continue
      const url=new URL(a.Target,'https://xlsx.invalid/'+folder)
      if(url.origin==='https://xlsx.invalid') result.set(a.Id,decodeURIComponent(url.pathname.slice(1)))
    }
    return result
  }
  const book='xl/workbook.xml'
  const path=links(book).get(first(xml(book),'sheet')?.attr.id)||'xl/worksheets/sheet1.xml'
  const sheet=xml(path)
  const shared=Array.from(elements(xml('xl/sharedStrings.xml'),'si'),v=>strings(v.body))
  const pictures=new Map(),duplicates=new Set(),warnings=[]
  if([...files.keys()].some(k=>/richData|cellimages/i.test(k))||/DISPIMG|\bvm=|#VALUE!/.test(sheet)) warnings.push(pictureWarning)
  const drawings=links(path)
  for(const drawing of elements(sheet,'drawing')){
    const part=drawings.get(drawing.attr.id)
    if(!part) continue
    const media=links(part),source=xml(part)
    for(const tag of ['oneCellAnchor','twoCellAnchor']){
      for(const {body} of elements(source,tag)){
        const from=first(body,'from')?.body||''
        const row=Number(first(from,'row')?.body)+1
        const image=files.get(media.get(first(body,'blip')?.attr.embed))
        if(image&&pictures.has(row)) duplicates.add(row)
        if(image) pictures.set(row,image)
      }
    }
  }
  for(const row of duplicates) warnings.push('แถว '+row+' มีหลายรูป กรุณาวางมุมบนซ้ายของรูปไว้ในช่องของแถวนั้น')
  // Floating pictures can be anchored to rows absent from sheetData.
  const occupied=new Set(pictures.keys())
  let columns,index=0
  const items=[]
  for(const {attr,body} of elements(sheet,'row')){
    const row=Number(attr.r)||index+1,values=new Map()
    index=row
    let n=0
    for(const cell of elements(body,'c')){
      const key=cell.attr.r?.replace(/\d/g,'')||String.fromCharCode(65+n)
      const v=first(cell.body,'v')?.body||''
      const t=cell.attr.t
      values.set(key,(t==='s'&&v?shared[Number(v)]||'':t==='inlineStr'?strings(cell.body):decode(v)).trim())
      n++
    }
    if(![...values.values()].some(Boolean)&&!pictures.has(row)) continue
    if(!columns){
      occupied.delete(row)
      columns=headers.map(h=>[...values].find(([,v])=>v===h)?.[0])
      if(columns.slice(0,3).some(c=>!c)) throw Error('หัวตารางต้องมี ชื่อสินค้า ร้านที่จะซื้อ และ รูปภาพ')
      continue
    }
    occupied.add(row)
    if(occupied.size>1000) throw Error('รองรับสินค้าไม่เกิน 1,000 แถวต่อไฟล์')
    const [name,shop,,cat,u,increment]=columns.map(c=>values.get(c)||'')
    const step=increment?Number(increment):defaultStep(u)
    if(!name||!shop||!(step>=0.000001&&step<=999999)||[name,shop,cat,u].some(v=>v.length>120)){
      warnings.push('ข้ามแถว '+row+' ตรวจชื่อ ร้าน ความยาว (ไม่เกิน 120 ตัว) และจำนวนเพิ่ม')
      continue
    }
    const image=pictures.get(row)
    if(!image) warnings.push('แถว '+row+' ไม่มีรูปใหม่')
    items.push({row,name,shop,cat:cat||'อื่นๆ',unit:fullUnit(u),step,image})
  }
  if(!columns) throw Error('ไม่พบตารางสินค้าในแผ่นงานแรก')
  if(occupied.size>1000) throw Error('รองรับสินค้าไม่เกิน 1,000 แถวต่อไฟล์')
  return {items,warnings}
}
export function planImport(existing,incoming){
  return {changes:mergeProducts(existing,incoming),remove:existing.filter(p=>p.sample).map(p=>p.id)}
}
export function mergeProducts(existing,incoming){
  const key=p=>JSON.stringify([p.shop,p.name])
  const all=new Map(existing.filter(p=>!p.sample).map(p=>[key(p),p]))
  const updates=new Map()
  for(const {name,shop,unit,cat,step,photo} of incoming){
    const prev=all.get(key({shop,name}))
    const product={id:prev?.id||crypto.randomUUID(),name,shop,unit,cat,step,photo:photo||prev?.photo}
    all.set(key(product),product)
    updates.set(product.id,product)
  }
  return [...updates.values()]
}
