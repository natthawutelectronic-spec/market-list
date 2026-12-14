import {layout,widths,labels,sizes} from './layout.mjs'
import {pdf} from './pdf.mjs'

export function render(job){
  const canvas=document.createElement('canvas')
  canvas.width=1680
  canvas.height=2376
  const ctx=canvas.getContext('2d')
  // Keep text metrics at raster resolution for consistent Thai shaping.
  function font(size){
    ctx.font=(size>=sizes.title||size===sizes.label?'bold ':'')+size*8+'px "Leelawadee UI",Tahoma,system-ui,sans-serif'
  }
  function measure(s,size){font(size);return ctx.measureText(s).width/8}
  function line(s,x,y,size,max=192){
    font(size)
    ctx.fillText(s,x*8,y*8,max*8)
  }
  function box(x,y,w,h){ctx.strokeRect(x*8,y*8,w*8,h*8)}
  function draw(block){
    let y=block.y
    const bottom=block.top+block.height
    if(bottom<297){
      ctx.setLineDash([22,14])
      ctx.beginPath()
      ctx.moveTo(128,bottom*8)
      ctx.lineTo(1624,bottom*8)
      ctx.stroke()
      ctx.setLineDash([])
      line('✂',7,bottom+2,5)
    }
    if(block.summary){
      line('รวมเงินทุกร้าน (บาท)',42,y+7,5,65)
      ctx.fillRect(880,(y+7)*8,480,2)
      return
    }
    for(const s of block.title){line(s,8,y+6,sizes.title);y+=8}
    for(const s of block.person){line(s,8,y+5.25,sizes.body);y+=7}
    y+=2
    function row(cells,height,size){
      let x=7
      cells.forEach((lines,j)=>{
        box(x,y,widths[j],height)
        const start=y+(height-lines.length*sizes.line)/2
        lines.forEach((s,i)=>line(s,x+2,start+5.25+i*sizes.line,size,widths[j]-4))
        x+=widths[j]
      })
      y+=height
    }
    row(labels,14,sizes.label)
    for(const r of block.rows) row([[],r.a,r.b,[],[]],r.h,sizes.body)
    if(block.total){
      box(7,y,162,10)
      line('รวมเงินทั้งสิ้น (บาท)',110,y+6.5,sizes.body,57)
      box(169,y,34,10)
    }
  }
  const images=layout(job,measure).map(page=>{
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.fillStyle='black'
    ctx.lineWidth=2
    page.forEach(draw)
    return canvas.toDataURL('image/jpeg',0.91)
  })
  canvas.width=0
  return images
}
export function attachment(images){
  const blob=pdf(images.map(src=>({width:1680,height:2376,
    bytes:Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0))})))
  if(blob.size>8*1024*1024) throw Error('PDF เกิน 8 MB กรุณาแบ่งรายการ')
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=()=>reject(Error('สร้าง PDF ไม่สำเร็จ'))
    reader.readAsDataURL(blob)
  })
}
