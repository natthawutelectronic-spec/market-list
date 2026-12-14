import {restore} from './model.mjs'
const key='market-list-v1'
export function load(){
  try{return restore(localStorage.getItem(key))}catch{return restore()}
}
export function save(state){
  try{localStorage.setItem(key,JSON.stringify(state))}
  catch{document.querySelector('#warning').textContent='บันทึกไม่ได้ ตรวจพื้นที่และสิทธิ์เก็บข้อมูลในเครื่อง'}
}
let db
export async function catalog(updates=[],remove=[]){
  if(!db) db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('market-list',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('products',{keyPath:'id'})
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('products',updates.length||remove.length?'readwrite':'readonly')
    const store=tx.objectStore('products')
    for(const id of remove) store.delete(id)
    for(const item of updates) store.put(item)
    const read=store.getAll()
    tx.oncomplete=()=>resolve(read.result)
    tx.onabort=()=>reject(Error('บันทึกสินค้าไม่ได้ โปรดตรวจพื้นที่ในเครื่อง'))
  })
}
export async function resize(blob){
  const src=URL.createObjectURL(blob)
  try{
    const image=new Image()
    image.src=src
    await image.decode()
    const scale=Math.min(1,400/Math.max(image.width,image.height))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(image.width*scale))
    canvas.height=Math.max(1,Math.round(image.height*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    return canvas.toDataURL('image/jpeg',0.84)
  }finally{URL.revokeObjectURL(src)}
}
