import {calculate,update,changePrice} from './orders.mjs'
const env=(s:string)=>Deno.env.get(s)||''
const secret=env('SUPABASE_SERVICE_ROLE_KEY')
const db=async(path:string,method='GET',value?:unknown)=>{
 const res=await fetch(env('SUPABASE_URL')+'/rest/v1/'+path,{method,headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(value)})
 if(!res.ok)throw Error('database')
 return res.json()
}
const catalog=async()=>(await db('bmf_web_catalog?id=eq.1&select=data'))[0].data
const sha=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('')
function customer(a:any){const {operator,...rest}=a;return rest}
Deno.serve(async req=>{
 const headers={'Access-Control-Allow-Origin':'https://price.bmf-seafood.com','Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
 const reply=(body:unknown,status=200)=>Response.json(body,{status,headers})
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST'||!req.headers.get('content-type')?.includes('application/json'))return reply({},405)
 try{
 const raw=await req.text()
 if(raw.length>16000)return reply({},413)
 const b=JSON.parse(raw),admin=new URL(req.url).pathname.endsWith('/admin')
 if(!admin){
  if(b.action==='catalog')return reply(await catalog())
  if(!/^[a-f0-9]{64}$/.test(b.token))return reply({},400)
  const hash=await sha(b.token)
  const found=(await db('bmf_web_queue?select=data&token_hash=eq.'+hash))[0]
  if(found)return reply(customer(found.data))
  if(b.action!=='order')return reply({},404)
  const doc=calculate(b,await catalog())
  const a=await db('rpc/bmf_accept_order','POST',{doc,receipt_key:hash,expected_rev:b.rev})
  return a?reply(customer(a)):reply({error:'ราคาเปลี่ยน กรุณาโหลดใหม่'},409)
 }
 const key=env('BMF_ORDER_KEY')
 if(key.length<32||req.headers.get('authorization')!=='Bearer '+key)return reply({},403)
 const save=async(path:string,prev:number,data:any)=>{
  const rows=await db(path+'&rev=eq.'+prev,'PATCH',{rev:data.rev,data})
  if(!rows.length)throw Object.assign(Error('ข้อมูลเปลี่ยน กรุณาโหลดใหม่'),{status:409})
  return rows[0].data
 }
 if(b.action==='queue')return reply({orders:(await db('bmf_web_queue?select=data&order=created_at.desc&limit=500')).map((r:any)=>r.data),...await catalog()})
 if(b.action==='catalog')return reply(await catalog())
 if(b.action==='price')return reply(await save('bmf_web_catalog?id=eq.1',b.rev,changePrice(await catalog(),b)))
 if(!/^BMF-[a-f0-9]{32}$/.test(b.id))return reply({},400)
 const path='bmf_web_queue?id=eq.'+b.id,old=(await db(path+'&select=data'))[0]?.data
 if(!old)return reply({},404)
 const next=update(old,b)
 return reply({order:next===old?old:await save(path,old.rev,next)})
 }catch(e:any){return reply({error:e.status?e.message:'ระบบยังไม่พร้อม กรุณาลองใหม่'},e.status||503)}
})
