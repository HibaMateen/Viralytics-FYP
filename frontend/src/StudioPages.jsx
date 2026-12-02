import {useEffect,useRef,useState} from 'react'
import {formats,niches,pkTime} from './analytics.js'
import {answer,generate,languages,questions} from './studio.js'
import {Button,Card,Empty,Field,Input,Link,Page,Select} from './ui.jsx'

export function Studio({d,a,local,update,ideas=false}) {
  const workspaceKey=ideas?'ideaOutput':'captionOutput'
  const [input,setInput]=useState(()=>{
    const defaults={topic:'',format:formats[0],tone:'Friendly',language:local.language||'English',audience:'Pakistani creators',length:'Medium',keywords:'',niche:d.profile?.niche||'Lifestyle'}
    const initial={...defaults,...local[workspaceKey]?.input}
    const topic=new URLSearchParams(location.search).get('topic')
    return topic?{...initial,topic}:initial
  })
  const out=local[workspaceKey]?.out||null
  const round=local[workspaceKey]?.round||0
  const setOut=(value,n=round)=>update(workspaceKey,{out:value,round:n,input})
  const set=k=>v=>setInput({...input,[k]:v})
  const dir=(out?.language||input.language)==='Urdu'?'rtl':'auto'
  const saved=local[ideas?'ideas':'captions']||[]
  function run(n) {
    if (!input.topic.trim() || !input.audience.trim()) return
    setOut({...generate({...input,topic:input.topic.trim()},n,a.byFormat.find(f=>f.median!=null)),language:input.language},n)
  }
  function save(text) { update(ideas?'ideas':'captions',[text,...saved.filter(x=>x!==text)].slice(0,40));d.setNotice('Saved in this browser.') }
  function plan(item) {
    const draft={id:crypto.randomUUID(),when:pkTime(Date.now()),format:input.format,caption:item.caption,tags:out.tags.join(' '),status:'Draft'}
    update('planner',[...local.planner||[],draft]);d.setNotice('Draft added to the weekly planner.')
  }
  return <Page title={ideas?'Hashtags and ideas':'Caption generator'} description="Contextual templates · Prototype generation · Hashtags are topic suggestions."><Card title="Content brief"><form onSubmit={e=>{e.preventDefault();run(0)}}><div className="row filters"><Input label="Topic" required maxLength={100} value={input.topic} onChange={set('topic')}/><Select label="Niche" options={niches} value={input.niche} onChange={set('niche')}/><Select label="Format" options={formats} value={input.format} onChange={set('format')}/><Select label="Tone" options={['Friendly','Bold','Helpful']} value={input.tone} onChange={set('tone')}/><Select label="Language" options={languages} value={input.language} onChange={set('language')}/><Input label="Audience" required maxLength={75} value={input.audience} onChange={set('audience')}/><Select label="Length" options={['Short','Medium','Long']} value={input.length} onChange={set('length')}/><Input label="Keywords (optional)" maxLength={150} value={input.keywords} onChange={set('keywords')}/></div><div className="row"><Button type="submit" kind="lime">Generate</Button>{out&&<Button onClick={()=>run(round+1)}>Regenerate</Button>}</div></form></Card>{out&&<><Card title="Suggested hashtags"><p>{out.reason}</p><div className="row">{out.tags.map(t=><Button key={t} onClick={()=>copy(t,d)}>{t}</Button>)}<Button kind="yellow" onClick={()=>copy(out.tags.join(' '),d)}>Copy all hashtags</Button></div></Card><div className="cards-two">{out.items.map((item,i)=><Card title={'Variation '+(i+1)} key={i}>{ideas&&<p dir={dir}>{item.idea}</p>}<Field label="Edit caption"><textarea className="input" dir={dir} rows={6} value={item.caption} onChange={e=>setOut({...out,items:out.items.map((x,j)=>j===i?{...x,caption:e.target.value}:x)})}/></Field><p dir={dir}>{item.cta}</p><div className="row"><Button onClick={()=>copy(item.caption,d)}>Copy</Button><Button kind="lime" onClick={()=>save(item.caption)}>Save</Button><Button onClick={()=>plan(item)}>Send to planner</Button></div></Card>)}</div></>}{saved.length>0&&<Card title={ideas?'Saved ideas':'Saved captions'}>{saved.map(t=><div className="comment" key={t}><p dir="auto">{t}</p><div className="row"><Button onClick={()=>copy(t,d)}>Copy</Button><Button onClick={()=>update(ideas?'ideas':'captions',saved.filter(x=>x!==t))}>Remove</Button></div></div>)}</Card>}</Page>
}
async function copy(text,d) {
  try { await navigator.clipboard.writeText(text);d.setNotice('Copied to clipboard.') }
  catch { d.setNotice('Clipboard unavailable. Select the text to copy it manually.') }
}
export function Assistant({a,weeks,local,update}) {
  const [question,setQuestion]=useState('')
  const [language,setLanguage]=useState(local.language||'English')
  const [busy,setBusy]=useState(false)
  const timer=useRef(null)
  useEffect(()=>()=>clearTimeout(timer.current),[])
  const chat=local.chat||[]
  function ask(q) {
    if (!q.trim()||busy) return
    setQuestion('');setBusy(true)
    const reply=answer(q,a,weeks,language)
    timer.current=setTimeout(()=>{update('chat',[...chat,{q,...reply,language}].slice(-30));setBusy(false)},280)
  }
  return <Page title="Analytics assistant" description="Rule-based replies use the active dataset and selected analytics range."><Card title="Suggested questions"><div className="row">{questions.map(q=><Button key={q} disabled={busy} onClick={()=>ask(q)}>{q}</Button>)}</div></Card><Card title="Conversation"><div className="scroll-panel" aria-live="polite">{chat.length?chat.map((x,i)=><div className="exchange" key={i}><p className="chat-user" dir="auto">{x.q}</p><div className="chat-bot" dir={x.language==='Urdu'?'rtl':'auto'}>{x.text} {x.route&&<Link to={x.route}>View evidence</Link>}</div></div>):<Empty>Choose a question or type your own.</Empty>}{busy&&<p role="status">Preparing response…</p>}</div><form onSubmit={e=>{e.preventDefault();ask(question)}}><div className="row filters"><Input label="Ask a question" required maxLength={300} value={question} onChange={setQuestion}/><Select label="Reply language" options={languages} value={language} onChange={setLanguage}/></div><div className="row"><Button type="submit" kind="lime" disabled={busy}>Send</Button><Button disabled={!chat.length||busy} onClick={()=>update('chat',[])}>Clear history</Button></div></form></Card></Page>
}
