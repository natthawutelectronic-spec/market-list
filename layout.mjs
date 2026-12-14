const words=new Intl.Segmenter('th',{granularity:'word'})
const graphemes=new Intl.Segmenter('th',{granularity:'grapheme'})
export const widths=[16,68,44,34,34]
export const sizes={title:6,body:5,label:4.8,line:7}
export const labels=[['ติ๊ก'],['สินค้า'],['จำนวน'],['หน่วยละ','(บาท)'],['รวมเงิน','(บาท)']]
export function wrap(text,width,size,measure){
  const lines=[]
  let line='',space=''
  for(const {segment:word} of words.segment(text)){
    if(!word.trim()){
      space+=word
      continue
    }
    if(line&&measure(line+space+word,size)>width){
      lines.push(line)
      line=''
    }
    if(line) line+=space
    space=''
    if(measure(word,size)<=width){
      line+=word
      continue
    }
    for(const {segment} of graphemes.segment(word)){
      if(line&&measure(line+segment,size)>width){
        lines.push(line)
        line=''
      }
      line+=segment
    }
  }
  if(line) lines.push(line)
  return lines
}
// All dimensions in mm. Allow 5 mm margins for a compact three-item slip.
export function layout({slips,buyer},measure){
  const pages=[]
  function place(content,height){
    const h=height<=89?99:height+12
    let page=pages.at(-1)
    if(!page||page.used+h>297){
      page={used:0,blocks:[]}
      pages.push(page)
    }
    page.blocks.push({...content,top:page.used,height:h,y:page.used+(h-height)/2,contentHeight:height})
    page.used+=h
  }
  for(const slip of slips){
    const title=wrap(slip.title,192,sizes.title,measure),person=wrap(buyer,192,sizes.body,measure)
    const header=title.length*8+person.length*7+16
    const capacity=297-12-header-10
    if(capacity<16) throw Error('ชื่อร้านหรือข้อมูลผู้ซื้อยาวเกินหน้า')
    const limit=Math.floor((capacity-2)/sizes.line)
    const rows=[]
    for(const i of slip.items){
      const left=wrap(i.name,widths[1]-4,sizes.body,measure).concat(wrap(i.note,widths[1]-4,sizes.body,measure))
      const right=wrap(i.qty+' '+i.unit,widths[2]-4,sizes.body,measure)
      for(let k=0;k<Math.max(left.length,right.length);k+=limit){
        const a=left.slice(k,k+limit),b=right.slice(k,k+limit)
        rows.push({a,b,h:2+sizes.line*Math.max(a.length,b.length)})
      }
    }
    let chunk=[],used=0
    for(const row of rows){
      if(used+row.h>capacity){
        place({title,person,rows:chunk},header+used)
        chunk=[]
        used=0
      }
      chunk.push(row)
      used+=row.h
    }
    place({title,person,rows:chunk,total:true},header+used+10)
  }
  if(slips.length>=2) place({summary:true},10)
  return pages.map(page=>page.blocks)
}
