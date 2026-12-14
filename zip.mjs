const encoder=new TextEncoder(), decoder=new TextDecoder()
const MB=1024*1024
export const fileLimit=32*MB
function check(ok,msg='ไฟล์ Excel เสียหรือรูปแบบไม่ถูกต้อง'){
  if(!ok) throw Error(msg)
}
const table=Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0)
  return n
})
function crc(data){
  let n=-1
  for(const b of data) n=(n>>>8)^table[(n^b)&255]
  return ~n>>>0
}
// Use the central directory so entries with trailing data descriptors work too.
export async function unzip(buffer){
  check(buffer.byteLength<=fileLimit,'ไฟล์ใหญ่เกิน 32 MB')
  const view=new DataView(buffer)
  const u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true)
  let end=buffer.byteLength-22
  while(end>=0&&end>=buffer.byteLength-65557&&u32(end)!==0x06054b50) end--
  check(end>=0&&u32(end)===0x06054b50,'กรุณาเลือกไฟล์ .xlsx ที่ไม่ล็อกรหัส')
  const count=u16(end+10), files=new Map()
  check(count<=2500,'ไฟล์ย่อยมากเกิน 2,500 ไฟล์')
  let offset=u32(end+16),total=0
  for(let i=0;i<count;i++){
    check(offset+46<=end&&u32(offset)===0x02014b50)
    const method=u16(offset+10),size=u32(offset+24),packed=u32(offset+20),pos=u32(offset+42)
    check(!(u16(offset+8)&1)&&[0,8].includes(method),'ไม่รองรับไฟล์เข้ารหัสหรือการบีบอัดชนิดนี้')
    total+=size
    check(total<=96*MB&&size<=12*MB,'แตกไฟล์ได้ไม่เกิน 96 MB รวม และ 12 MB ต่อไฟล์ย่อย')
    const len=u16(offset+28),path=decoder.decode(new Uint8Array(buffer,offset+46,len))
    check(pos+30<=end&&u32(pos)===0x04034b50&&!files.has(path))
    const start=pos+30+u16(pos+26)+u16(pos+28)
    check(start+packed<=end)
    let data=new Uint8Array(buffer,start,packed)
    if(method===8){
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      const bytes=new Uint8Array(size)
      let n=0
      const reader=stream.getReader()
      while(true){
        const {done,value:chunk}=await reader.read()
        if(done) break
        n+=chunk.length
        if(n>size){
          await reader.cancel()
          throw Error('ขนาดแตกไฟล์เกินที่ระบุ')
        }
        bytes.set(chunk,n-chunk.length)
      }
      check(n===size)
      data=bytes
    }
    check(data.length===size&&crc(data)===u32(offset+16))
    files.set(path,data)
    offset+=46+len+u16(offset+30)+u16(offset+32)
  }
  return files
}
// Store template entries uncompressed.
export function zip(entries){
  const local=[],directory=[]
  let position=0,dirSize=0
  const word=n=>[n&255,n>>>8&255],long=n=>[...word(n),...word(n>>>16)]
  for(const [path,value] of Object.entries(entries)){
    const name=encoder.encode(path),data=typeof value==='string'?encoder.encode(value):value
    const common=[20,0,0,8,0,0,0,0,33,0,...long(crc(data)),...long(data.length),...long(data.length),...word(name.length),0,0]
    local.push(Uint8Array.of(80,75,3,4,...common),name,data)
    directory.push(Uint8Array.of(80,75,1,2,20,0,...common,...Array(10).fill(0),...long(position)),name)
    position+=30+name.length+data.length
    dirSize+=46+name.length
  }
  const count=word(directory.length/2)
  return new Blob([...local,...directory,Uint8Array.of(80,75,5,6,0,0,0,0,...count,...count,...long(dirSize),...long(position),0,0)],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
