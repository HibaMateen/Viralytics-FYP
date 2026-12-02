import {useEffect,useState} from 'react'
import {addDays,dateKey,days,formats,pkTime,weekKey,windows} from './analytics.js'
import {WeekNav} from './ReportPages.jsx'
import {Button,Card,Empty,Field,Input,Link,Page,Select} from './ui.jsx'

export function Planner({d,a,local,update,upload=false}) {
  const [week,setWeek]=useState(()=>weekKey(dateKey()))
  const slot=new URLSearchParams(location.search).get('slot')?.split('-').map(Number)
  const [draft,setDraft]=useState(()=>({when:slot&&slot[0]>=0&&slot[0]<7&&slot[1]>=0&&slot[1]<4?addDays(week,slot[0])+'T'+String(slot[1]*6).padStart(2,'0')+':00':pkTime(Date.now()+3600000),format:formats[0],caption:'',tags:'',status:'Draft'}))
  const [video,setVideo]=useState(null)
  useEffect(()=>()=>{if(video)URL.revokeObjectURL(video)},[video])
  const rows=local.planner||[]
  const visible=rows.filter(x=>x.when.slice(0,10)>=week&&x.when.slice(0,10)<=addDays(week,6))
  const change=k=>v=>setDraft({...draft,[k]:v})
  const status=x=>!d.live&&x.status==='Scheduled'&&x.when<=pkTime(Date.now())?'Published (simulated)':x.status
  function save(next) {
    if (!draft.when||(!draft.caption.trim()&&!video)) {d.setNotice('Enter a caption or select a video and choose a date.');return}
    if (next==='Scheduled'&&draft.when<=pkTime(Date.now())) {d.setNotice('Choose a future PKT time.');return}
    const item={...draft,id:draft.id||crypto.randomUUID(),status:next}
    update('planner',[...rows.filter(x=>x.id!==item.id),item]);setWeek(weekKey(item.when.slice(0,10)));setDraft({...draft,id:undefined,caption:'',tags:'',status:'Draft'});setVideo(null);d.setNotice(next==='Scheduled'?'Demo schedule saved.':'Draft saved.')
  }
  return <Page title={upload?'Upload and schedule':'Weekly content planner'} description={d.live?'Drafts are stored in this browser. Use live Reels upload for publishing.':'Demo schedules only simulate publishing. Times are Pakistan Standard Time.'}>
    {d.live&&<p><Link to="upload" button>Open live Reels scheduler</Link></p>}
    <Card title="Recommended windows"><div className="row">{a.topSlots.length?a.topSlots.map(s=><Button key={s.group} onClick={()=>change('when')(addDays(week,s.day)+'T'+String(s.window*6).padStart(2,'0')+':00')}>{days[s.day]} {windows[s.window]} PKT</Button>):<Empty/>}</div></Card>
    <div className="cards-two"><Card title={draft.id?'Edit entry':'New entry'}><div className="row filters"><Input label="Publish at (PKT)" type="datetime-local" value={draft.when} onChange={change('when')}/><Select label="Format" options={formats} value={draft.format} onChange={change('format')}/></div><Field label="Caption"><textarea className="input" rows={4} maxLength={2200} value={draft.caption} onChange={e=>change('caption')(e.target.value)}/></Field><Input label="Hashtags" value={draft.tags} onChange={change('tags')}/><Field label="Preview a local video"><input type="file" accept="video/*" onChange={e=>setVideo(e.target.files[0]?URL.createObjectURL(e.target.files[0]):null)}/></Field>{video&&<video className="preview" src={video} controls/>}<div className="row filters"><Button onClick={()=>save('Draft')}>Save draft</Button>{!d.live&&<Button kind="lime" onClick={()=>save('Scheduled')}>Schedule demo post</Button>}</div></Card>
    <Card title="Your week"><WeekNav week={week} setWeek={setWeek}/>{days.map((day,i)=>{const date=addDays(week,i);return <div className="calendar-day" key={day}><div className="row"><strong>{day} {date.slice(5)}</strong><Button onClick={()=>setDraft({when:date+'T18:00',format:formats[0],caption:'',tags:'',status:'Draft'})}>Add slot</Button></div>{visible.filter(x=>x.when.startsWith(date)).map(x=><article className="comment" key={x.id}><span className="badge">{status(x)}</span><p>{x.when.slice(11)} · {x.format} · {x.caption || 'Video slot'}</p><p dir="auto">{x.tags}</p><div className="row"><Button onClick={()=>setDraft(x)}>Edit</Button><Button onClick={()=>{update('planner',rows.filter(y=>y.id!==x.id));if(draft.id===x.id)setDraft({...draft,id:undefined,caption:'',tags:''})}}>Delete</Button></div></article>)}</div>})}</Card></div>
  </Page>
}
