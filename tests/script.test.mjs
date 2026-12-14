import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {pdf} from '../pdf.mjs'

const code=readFileSync(new URL('../apps-script/Code.gs',import.meta.url),'utf8')
const input={key:crypto.randomUUID(),contentHash:'a'.repeat(64),
  pdfBase64:Buffer.from(await pdf([{width:1,height:1,bytes:Uint8Array.of(255,216,255,217)}]).arrayBuffer()).toString('base64')}
function setup(){
  const props={SECRET:input.key,PRINTER_EMAIL:'printer'}
  const sent=[]
  let locked=false
  const context=vm.createContext({
    ContentService:{MimeType:{JSON:1},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>props[k]=v})},
    LockService:{getScriptLock:()=>({waitLock(){locked=true},hasLock:()=>locked,releaseLock(){locked=false}})},
    Utilities:{formatDate:()=> 'today',base64Decode:s=>Buffer.from(s,'base64'),
      newBlob:b=>({getDataAsString:()=>b.toString('latin1')})},
    MailApp:{sendEmail:mail=>{assert.ok(locked);sent.push(mail)}}
  })
  vm.runInContext(code,context)
  return {context,sent,props,post:(values={})=>context.doPost({postData:{contents:JSON.stringify({...input,...values})}})}
}
test('ปฏิเสธรหัสผิด PDF ปลอม และไม่ส่งเมื่อทดสอบ',()=>{
  const {post,sent}=setup()
  assert.equal(post({key:''}).ok,false)
  assert.equal(post({pdfBase64:'JVBERi0='}).ok,false)
  assert.equal(post({test:true}).ok,true)
  assert.equal(sent.length,0)
})
test('ล็อกปลายทาง ตรวจซ้ำ force และโควต้า',()=>{
  const {post,sent}=setup()
  const first=post({to:'other'})
  assert.ok(first.ok)
  assert.equal(sent[0].to,'printer')
  assert.equal(post().duplicate,true)
  assert.equal(post().sentAt,first.sentAt)
  for(let i=1;i<30;i++) assert.ok(post({force:true}).ok)
  assert.match(post({force:true}).error,/โควต้า/)
  assert.equal(sent.length,30)
})
test('ส่งพลาดไม่บันทึกและล้างประวัติวันก่อน',()=>{
  const {post,props,context}=setup()
  const original=context.MailApp.sendEmail
  context.MailApp.sendEmail=()=>{throw Error()}
  assert.equal(post().ok,false)
  assert.equal(props.PRINT_LOG,undefined)
  context.MailApp.sendEmail=original
  props.PRINT_LOG=JSON.stringify({date:'past',count:30,hashes:{}})
  assert.equal(post().ok,true)
  assert.equal(JSON.parse(props.PRINT_LOG).count,1)
})
