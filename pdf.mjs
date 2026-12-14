export function pdf(images){
  const encoder=new TextEncoder()
  const parts=[],offsets=[0]
  let length=0
  function add(data){
    const bytes=typeof data==='string'?encoder.encode(data):data
    parts.push(bytes)
    length+=bytes.length
  }
  function object(content,stream){
    offsets.push(length)
    add((offsets.length-1)+' 0 obj\n<< '+content)
    if(stream){
      add(' /Length '+stream.length+' >>\nstream\n')
      add(stream)
      add('\nendstream')
    }else add(' >>')
    add('\nendobj\n')
  }
  add('%PDF-1.4\n%âãÏÓ\n')
  object('/Type /Catalog /Pages 2 0 R')
  object('/Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+']')
  for(const {bytes,width,height} of images){
    const id=offsets.length
    object('/Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R')
    object('/Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',bytes)
    object('',encoder.encode('q 595.28 0 0 841.89 0 0 cm /Im Do Q'))
  }
  const start=length
  add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
  for(const offset of offsets.slice(1)) add(String(offset).padStart(10,'0')+' 00000 n \n')
  add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n')
  return new Blob(parts,{type:'application/pdf'})
}
