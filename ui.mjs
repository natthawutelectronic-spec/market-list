export const $=selector=>document.querySelector(selector)
export function el(tag,text='',className=''){
  const node=document.createElement(tag)
  node.className=className
  node.textContent=text
  return node
}
export function button(text,action,style=''){
  const b=el('button',text,style)
  b.onclick=async()=>{
    try{await action()}catch(e){alert(e.message||'ทำรายการไม่สำเร็จ')}
  }
  return b
}
export function field(title,value='',type='text',max=120){
  const label=el('label',title),input=el('input')
  input.type=type
  input.maxLength=max
  input.value=value
  label.append(input)
  return {label,input,get value(){return input.value.trim()}}
}
export function img(src,style='thumb'){
  const image=el('img','',style)
  image.alt=''
  image.loading=style==='pic'?'lazy':'eager'
  image.src=src
  return image
}
export const dialog=$('dialog'),panel=$('section')
export function screen(title,back=()=>dialog.close()){
  panel.replaceChildren(button('← กลับ',back),el('h2',title))
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
  panel.firstChild.focus()
}
