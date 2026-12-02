import {useState} from 'react'
import {addDays,fmt,pct,weekly} from './analytics.js'
import {csv,download,pdf} from './exports.js'
import {FormatTable} from './AnalyticsPages.jsx'
import {Button,Card,Empty,Link,Mood,Page,PostLink,Range,Table} from './ui.jsx'

const source=d=>d.live?'Instagram data · prototype sentiment rules':'DEMONSTRATION DATA · Fictional creator'
const change=(before,after)=>before==null||after==null?'—':(after>before?'+':'')+fmt(after-before)
export function WeekNav({week,setWeek}) {
  return <div className="row week-nav"><Button onClick={()=>setWeek(addDays(week,-7))}>Previous week</Button><b>{week} – {addDays(week,6)} PKT</b><Button onClick={()=>setWeek(addDays(week,7))}>Next week</Button></div>
}
export function Weekly({d,recs}) {
  const [week,setWeek]=useState(d.referenceWeek)
  const [now,prev]=weekly(d.posts,d.comments,week)
  const rows=[
    ['Posts',prev.rows.length,now.rows.length,change(prev.rows.length,now.rows.length)],
    ['Likes + comments',fmt(prev.engagement),fmt(now.engagement),change(prev.engagement,now.engagement)],
    ['Reach',fmt(prev.reach),fmt(now.reach),change(prev.reach,now.reach)],
    ['Negative comment share',pct(prev.negative),pct(now.negative),change(prev.negative,now.negative)+' pp'],
    ['Median E/F',pct(prev.median),pct(now.median),change(prev.median,now.median)+' pp'],
  ]
  const actions=recs.filter(r=>r[3]!=='planner').slice(0,2)
  return <Page title="Weekly summary" description={source(d)} action={<Button kind="lime" onClick={()=>download('viralytics-week-'+week+'.csv',csv([[source(d)],['Week',week],['Metric','Previous','Selected','Change'],...rows,['Top post',now.top?.caption],...actions.map(r=>['Next action',r[2]])]),'text/csv;charset=utf-8')}>Download summary</Button>}><WeekNav week={week} setWeek={setWeek}/><Card title="Week-over-week comparison"><Table headers={['Metric','Previous week','Selected week','Change']} rows={rows}/></Card><div className="cards-two"><Card title="Top post and sentiment">{now.top?<p><PostLink post={now.top}/> · {pct(now.top.ef)}</p>:<Empty/>}<Mood value={now.mood}/></Card><Card title="Next week’s actions">{!actions.length?<Empty/>:actions.map(r=><p key={r[0]}>{r[2]} <Link to={r[3]}>See evidence</Link></p>)}</Card></div></Page>
}
export function Alerts({alerts,local,update}) {
  const [only,setOnly]=useState(false)
  const flags=local.alerts||{}
  const shown=alerts.filter(x=>flags[x.id]!=='dismissed'&&(!only||flags[x.id]!=='read'))
  return <Page title="Performance alerts" description="Threshold-based checks compare measured posts and recent weeks." action={<Button onClick={()=>setOnly(!only)}>{only?'Show all':'Show unread'}</Button>}><div className="cards-two">{shown.length?shown.map(x=><Card key={x.id} title={x.title}><div className="row"><span className={'badge '+(x.severity==='High'?'mood-Negative':'mood-Neutral')}>{x.severity}</span>{flags[x.id]!=='read'&&<span className="badge">Unread</span>}<time>{x.date}</time></div><p>{x.detail}</p><p><Link to={x.route}>Open analytics</Link></p><div className="row"><Button disabled={flags[x.id]==='read'} onClick={()=>update('alerts',{...flags,[x.id]:'read'})}>Mark as read</Button><Button onClick={()=>update('alerts',{...flags,[x.id]:'dismissed'})}>Dismiss</Button></div></Card>):<Empty>No matching alerts.</Empty>}</div></Page>
}
export function Reports({d,a,posts,range,setRange}) {
  const profile=d.profile||{}
  const totals=[['Followers',fmt(d.followers)],['Posts',posts.length],['Median E/F',pct(a.overall.median)],['Reach',fmt(a.reach)],['Likes',fmt(a.likes)],['Comments',fmt(a.comments)],['Saves',fmt(a.saves)],['Shares',fmt(a.shares)]]
  const heading=[source(d),'Viralytics Media Kit - @'+(profile.username||'unavailable'),'Range: '+(range[0]||'Beginning')+' to '+(range[1]||'Present')+' PKT','Niche: '+(profile.niche||'Unavailable')]
  function exportCsv(){download('viralytics-report.csv',csv([[source(d)],['Creator',profile.username],['From',range[0],'Through',range[1]],...totals,...Object.entries(a.mood),[],['Date','Format','Topic','Caption','Likes','Comments','Reach','Saves','Shares','E/F %'],...posts.map(p=>[p.date,p.format,p.topic,p.caption,p.likes,p.comments,p.reach,p.saves,p.shares,p.ef?.toFixed(2)])]),'text/csv;charset=utf-8')}
  function exportPdf(){download('viralytics-media-kit.pdf',pdf([...heading,'',...totals.map(x=>x.join(': ')),'','Sentiment: '+Object.entries(a.mood).map(x=>x.join(' ')).join(', '),'','Formats',...a.byFormat.map(x=>x.group+' | '+x.count+' posts | '+pct(x.median)+' median E/F'),'','Top posts',...a.ranked.slice(0,3).map(p=>pct(p.ef)+' | '+p.caption)]),'application/pdf')}
  return <Page title="Reports and media kit" description="Review the selected range before exporting."><div className="no-print"><Range range={range} setRange={setRange}/><div className="row filters"><Button kind="lime" onClick={exportPdf}>Download PDF</Button><Button onClick={()=>window.print()}>Print report</Button><Button onClick={exportCsv}>Export CSV</Button></div></div><div className="report"><Card title="Media kit preview"><span className="badge">{source(d)}</span><h2>{profile.display_name||profile.username||'Creator unavailable'}</h2><p>{profile.biography}</p><p>{heading[2]} · {heading[3]}</p><Table headers={['Metric','Value']} rows={totals}/><h3>Content performance</h3><FormatTable rows={a.byFormat}/><h3>Audience sentiment</h3><Mood value={a.mood}/><p className="hint">Audience demographics are unavailable.</p><h3>Top posts</h3>{a.ranked.length?a.ranked.slice(0,3).map(p=><p key={p.id}><PostLink post={p}/> · {pct(p.ef)}</p>):<Empty/>}</Card></div></Page>
}
