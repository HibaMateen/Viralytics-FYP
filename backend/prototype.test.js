import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createDecipheriv } from 'node:crypto'

process.env.ENCRYPTION_KEY='42'.repeat(32)
process.env.IG_APP_ID='mock-app'
process.env.IG_APP_SECRET='mock-secret'
process.env.IG_REDIRECT_URI='https://viralytics.test/auth/callback'
const {default:app}=await import('./server.js')
const {default:pool}=await import('./db.js')
const client=globalThis.fetch

test('mocked OAuth returns independent account sessions and scopes API reads', async t=>{
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port
  const users=new Map()
  let current=''
  t.mock.method(pool,'query',async(sql,args)=>{
    if(sql.includes('INSERT INTO app.users')){
      const id=String(users.size+1)
      users.set(id,args)
      return {rows:[{id}]}
    }
    if(sql.includes('FROM app.users')){
      assert.equal(args.length,1)
      const row=users.get(args[0])
      return {rows:row?[{id:args[0],username:row[1],active:true}]:[]}
    }
    if(sql.includes('FROM staging.posts')) return {rows:[{caption:users.get(args[0])[1]+' only'}]}
    throw new Error('Unexpected database query')
  })
  t.mock.method(globalThis,'fetch',async(input,options)=>{
    const url=new URL(input)
    if(url.hostname==='api.instagram.com'){
      current=options.body.get('code')
      return Response.json({access_token:'short-'+current,permissions:['instagram_business_content_publish']})
    }
    if(url.pathname==='/access_token') return Response.json({access_token:'long-'+current,expires_in:3600})
    if(url.pathname==='/me') return Response.json({user_id:current,username:current,account_type:'BUSINESS'})
    throw new Error('Unexpected OAuth URL')
  })
  const request=(path,options)=>client(base+path,{redirect:'manual',...options})
  async function login(code) {
    const first=await request('/auth/login')
    assert.equal(first.status,302)
    const state=new URL(first.headers.get('location')).searchParams.get('state')
    const cookie=first.headers.getSetCookie()[0].split(';')[0]
    const bad=await request('/auth/callback?code='+code+'&state=wrong',{headers:{cookie}})
    assert.match(bad.headers.get('location'),/invalid-state/)
    const cb=await request('/auth/callback?code='+code+'&state='+state,{headers:{cookie}})
    assert.match(cb.headers.get('location'),/connected/)
    return cb.headers.getSetCookie().find(x=>x.startsWith('viralytics_session=')).split(';')[0]
  }
  assert.equal((await request('/api/posts')).status,401)
  const first=await login('creator-a')
  const second=await login('creator-b')
  for(const [cookie,user] of [[first,'creator-a'],[second,'creator-b']]){
    const account=await (await request('/api/account',{headers:{cookie}})).json()
    assert.equal(account.username,user)
    const posts=await (await request('/api/posts',{headers:{cookie}})).json()
    assert.equal(posts[0].caption,user+' only')
    assert.equal((await request('/api/prototype/sentiment',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:'{"text":"zabardast"}'})).status,200)
  }
  const blob=Buffer.from(users.get('1')[3],'base64')
  const decipher=createDecipheriv('aes-256-gcm',Buffer.from(process.env.ENCRYPTION_KEY,'hex'),blob.subarray(0,12))
  decipher.setAuthTag(blob.subarray(12,28))
  assert.equal(Buffer.concat([decipher.update(blob.subarray(28)),decipher.final()]).toString(),'long-creator-a')
  const forged=first.replace(/=1\./,'=2.')
  assert.equal((await request('/api/posts',{headers:{cookie:forged}})).status,401)
  assert.equal((await request('/auth/logout',{method:'POST',headers:{origin:'https://evil.invalid',cookie:first}})).status,403)
  const logout=await request('/auth/logout',{method:'POST',headers:{cookie:first}})
  assert.match(logout.headers.getSetCookie()[0],/viralytics_session=;/)
})
