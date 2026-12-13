import {P,frozen,foamData} from './catalog.mjs'
function check(ok,message='ตรวจสอบข้อมูลอีกครั้ง',status=400){
 if(!ok)throw Object.assign(new Error(message),{status})
}
const round=n=>Math.round(n*100)/100
const thai=()=>new Date(Date.now()+25200000)
const display=d=>d.toISOString().slice(0,10).split('-').reverse().join('/')
const text=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[\x00-\x1f]/.test(s)
export function calculate(input,catalog){
 const {cart,profile}=input
 check(Array.isArray(profile)&&profile.length===5&&profile.every(x=>text(x,400))&&/^0\d{8,9}$/.test(profile[2]),'ตรวจสอบข้อมูลผู้รับ')
 check(cart&&typeof cart==='object'&&!Array.isArray(cart)&&Object.keys(cart).length)
 check(catalog.rev===input.rev,'ราคามีการเปลี่ยนแปลง โปรดตรวจอีกครั้ง',409)
 const items=Object.entries(cart).map(([i,amount])=>{
  const p=P[i]
  check(/^\d+$/.test(i)&&p&&Number.isInteger(amount)&&amount<10000&&amount>=(p.pack||p.size.includes('10 กก')?10:1)&&(!p.pack||amount%5===0),'จำนวนไม่ตรงหน่วยขาย')
  const price=catalog.price[i]
  check(Number.isInteger(price)&&price>0,'สินค้ายังไม่เปิดขาย')
  return {i,name:p.name,unit:p.unit,category:p.category,pack:p.pack,price,amount}
 })
 const foam=foamData(items),subtotal=items.reduce((n,x)=>n+x.amount*x.price,0)
 const now=thai(),late=now.toISOString().slice(11,16)>=catalog.time&&items.some(x=>x.category===frozen)
 const ship=display(new Date(+now+(late?86400000:0)))
 check(ship===input.ship&&input.total===subtotal+foam.boxes*70,'รอบส่งหรือยอดเปลี่ยน กรุณาตรวจสอบอีกครั้ง',409)
 return {id:'BMF-'+crypto.randomUUID().replaceAll('-',''),items,foam,subtotal,total:input.total,ship,late,status:0,profile,carrier:'',rev:1,created:new Date().toISOString()}
}
export function update(a,b){
 if(b.action==='paid'&&a.final)return a
 check(a.rev===b.rev,'มีผู้แก้ไขแล้ว กรุณาโหลดข้อมูลล่าสุด',409)
 const next={...a,rev:a.rev+1,operator:b.operator}
 if(['carrier','advance'].includes(b.action)){
  check(text(b.carrier,120)&&a.status<3,'ตรวจสอบขนส่งและสถานะ')
  next.carrier=b.carrier.trim()
  if(b.action==='advance')next.status++
 }else if(b.action==='quote'){
  check(!a.final&&a.status>0&&Array.isArray(b.weights)&&b.weights.length===a.items.length)
  const items=a.items.map((p,i)=>{
   let amount=b.weights[i]
   check(Number.isFinite(amount)&&amount>0&&amount<10000&&amount===round(amount)&&(p.pack||amount===p.amount))
   return {...p,amount}
  })
  check(Number.isFinite(b.freight)&&b.freight>=0&&b.freight<1e6&&round(b.freight)===b.freight)
  const foam=foamData(items)
  next.original=a.original||{items:a.items,foam:a.foam,total:a.total,subtotal:a.subtotal}
  next.items=items;next.foam=foam;next.subtotal=round(items.reduce((n,x)=>n+round(x.amount*x.price),0))
  next.total=round(next.subtotal+70*foam.boxes)
  next.quote=[next.subtotal,foam.boxes*70,b.freight]
 }else if(b.action==='paid'){
  check(a.quote&&a.status>=1&&b.confirmed===true)
  next.final=a.quote;next.paidDate=thai().toISOString().slice(0,10);next.paid=display(thai())
 }else check(false)
 return next
}
export function changePrice(c,b){
 check(c.rev===b.rev,'ราคาเปลี่ยนแล้ว กรุณาโหลดใหม่',409)
 check(Array.isArray(b.price)&&b.price.length===P.length&&b.price.every(p=>Number.isInteger(p)&&p>=0&&p<1e6)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time))
 return {rev:c.rev+1,time:b.time,price:b.price,edited:new Date().toISOString()}
}
