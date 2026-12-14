const units = new Map(Object.entries({'กก.':'กิโลกรัม','ก.':'กรัม','ล.':'ลิตร','มล.':'มิลลิลิตร'}))
export const fullUnit = u => units.get(u) || u || 'ชิ้น'
export const defaultStep = u => fullUnit(u)==='กิโลกรัม' ? 0.5 : 1
export const day = d => [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')
export const dateLabel = d => new Intl.DateTimeFormat('th-TH',{weekday:'long'}).format(d)
  +' ที่ '+d.getDate()+' '+new Intl.DateTimeFormat('th-TH',{month:'long'}).format(d)
export function daysAgo(key,now=new Date()){
  const stamp=k=>{const [y,m,d]=k.split('-'); return Date.UTC(y,m-1,d)}
  return Math.round((stamp(day(now))-stamp(key))/86400000)
}
const str = x => typeof x==='string'
const record = x => x && typeof x==='object' && !Array.isArray(x)
function cartItems(x){
  return Object.fromEntries(Object.entries(record(x)?x:{}).filter(([,v])=>
    record(v)&&Number.isFinite(v.qty)&&v.qty>0&&v.qty<=999999&&str(v.note)))
}
export function restore(raw){
  let s
  try { s=JSON.parse(raw) } catch {}
  if(!record(s)) s={}
  const settings={}
  for(const k of ['name','tel','url','key']) settings[k]=str(s.settings?.[k])?s.settings[k]:''
  return {settings,big:s.big===true,cart:cartItems(s.cart),last:cartItems(s.last),
    history:Object.fromEntries(Object.entries(cartItems(s.history)).filter(([,v])=>
      str(v.date)&&Number.isFinite(daysAgo(v.date))&&str(v.unit)&&Number.isSafeInteger(v.count))),
    date:str(s.date)?s.date:'',
    runs:Array.isArray(s.runs)?s.runs.filter(r=>str(r?.shop)&&str(r.signature)&&Number.isSafeInteger(r.number)):[],
    sent:str(s.sent?.hash)&&Number.isFinite(new Date(s.sent.time).getTime())?s.sent:null}
}
export function forgetProducts(state,ids){
  for(const id of ids){
    for(const list of [state.cart,state.history,state.last]) delete list[id]
  }
}
export function change(cart,p,direction){
  const old=cart[p.id]
  const qty=Math.round(((old?.qty||0)+direction*p.step)*1e6)/1e6
  if(qty<=0) delete cart[p.id]
  else if(qty<=999999) cart[p.id]={qty,note:old?.note||''}
}
export function groups(products,cart){
  const shops=new Map()
  for(const p of products) if(Object.hasOwn(cart,p.id)){
    if(!shops.has(p.shop)) shops.set(p.shop,[])
    const {qty,note}=cart[p.id]
    shops.get(p.shop).push({id:p.id,name:p.name,unit:fullUnit(p.unit),qty,note})
  }
  return Array.from(shops,([shop,items])=>({shop,items}))
}
export function order(state,products,now=new Date()){
  const date=day(now), {name,tel}=state.settings
  const runs=date===state.date?state.runs:[]
  const slips=groups(products,state.cart).map(({shop,items})=>{
    const signature=JSON.stringify(items.map(i=>JSON.stringify([i.name,i.qty,i.unit,i.note])).sort())
    const prior=runs.filter(r=>r.shop===shop)
    const number=prior.find(r=>r.signature===signature)?.number ?? prior.length+1
    return {shop,items,signature,number,title:shop+' · ครั้งที่ '+number+' ของวันนี้ · '+dateLabel(now)}
  })
  return {date,slips,buyer:[name&&'ผู้ซื้อ: '+name,tel&&'โทร '+tel].filter(Boolean).join(' · '),
    content:JSON.stringify([date,name,tel,slips.map(s=>JSON.stringify([s.shop,s.signature])).sort()])}
}
export function printed(state,job){
  if(state.date!==job.date){state.date=job.date;state.runs=[]}
  state.last={}
  for(const {shop,items,signature,number} of job.slips){
    const copy=state.runs.some(r=>r.shop===shop&&r.signature===signature)
    if(!copy) state.runs.push({shop,signature,number})
    for(const {id,qty,note,unit} of items){
      state.last[id]={qty,note}
      if(!copy) state.history[id]={qty,note,unit,date:job.date,count:(state.history[id]?.count||0)+1}
    }
  }
}
export async function hash(content){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content))
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
