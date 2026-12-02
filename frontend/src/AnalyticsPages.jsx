import {useState} from 'react'
import {analytics, classify, commentsFor, days, distribution, fmt, formats, labels, niches, pct, sentiment, windows} from './analytics.js'
import {Button,Card,Chart,Empty,Field,Input,Link,Metric,Mood,Page,PostCard,PostLink,Range,Select,Table} from './ui.jsx'

const fmtSeries = [['avg','Average E/F %','#a78bfa'],['median','Median E/F %','#c6ff3d']]
const moodSeries = labels.map((k,i)=>[k,k,['#5eea8f','#ffd93d','#ff8fb8'][i]])
export function FormatTable({rows}) {
  return rows.length ? <Table headers={['Group','Posts','Measured E/F','Likes','Comments','Average E/F','Median E/F']} rows={rows.map(x=>[x.group,x.count,x.eligible,fmt(x.likes),fmt(x.comments),pct(x.avg),pct(x.median)])}/> : <Empty/>
}
export function Dashboard({d,a,range,setRange,recs,alerts}) {
  return <Page title="Creator dashboard" description="Instagram performance · Pakistan Standard Time" action={<Button kind="lime" onClick={d.sync} disabled={d.busy}>{d.busy?'Syncing…':'Sync Now'}</Button>}>
    <Range range={range} setRange={setRange}/>
    <div className="metrics">{[['Followers',d.followers,'bg-lime'],['Posts in range',a.overall.count,'bg-purple'],['Average E/F',pct(a.overall.avg),'bg-yellow'],['Total post reach',a.reach,'bg-blue'],['Likes',a.likes],['Comments',a.comments],['Saves',a.saves],['Shares',a.shares]].map(([label,value,color])=><Metric key={label} label={label} value={typeof value==='string'?value:fmt(value)} color={color}/>)}</div>
    <div className="cards-two"><Card title="Weekly likes + comments"><Chart rows={a.byWeek} axis="week" series={ [['engagement','Interactions','#a78bfa']] }/></Card><Card title="Audience sentiment"><Mood value={a.mood}/><p><Link to="sentiment">Explore comments</Link></p><h3>Best performing format</h3><p>{a.byFormat.find(x=>x.median!=null)?.group || 'Insufficient data'} · <Link to="engagement">Compare formats</Link></p><h3>Best time to post</h3><p>{a.topSlots[0]?.group || 'Insufficient data'} · <Link to="best-time">See posting windows</Link></p></Card></div>
    <Card title="Followers history"><Chart rows={d.followersHistory.filter(x=>(!range[0]||x.date>=range[0])&&(!range[1]||x.date<=range[1]))} axis="date" series={ [['followers','Followers','#7dd3fc']] }/></Card>
    <Card title="Top-performing posts">{a.ranked.length?<div className="post-grid">{a.ranked.slice(0,3).map(p=><PostCard key={p.id} post={p}/>)}</div>:<Empty/>}</Card>
    <div className="cards-two"><Card title="Recent recommendations">{recs.slice(0,3).map(r=><p key={r[0]}><Link to={r[3]}>{r[0]}</Link></p>)}{!recs.length&&<Empty/>}</Card><Card title="Performance alerts">{alerts.length?alerts.slice(0,3).map(x=><p key={x.id}><Link to={x.route}>{x.title}</Link></p>):<Empty>No active alerts.</Empty>}<p><Link to="alerts">Open alert center</Link></p></Card></div>
  </Page>
}
export function Posts({d,posts,comments,id,range,setRange}) {
  const [query,setQuery]=useState('')
  const [format,setFormat]=useState('')
  const [sort,setSort]=useState('Recent')
  const [view,setView]=useState('Grid')
  if (id) {
    const post=d.posts.find(p=>p.id===id)
    const messages=post?commentsFor(d.comments,[post]):[]
    return <Page title="Post detail" description={post?.date || 'Post unavailable'} action={<Link to="posts" button>Back to posts</Link>}>{post?<div className="cards-two"><PostCard post={post}/><Card title="Comments"><Mood value={distribution(messages)}/>{messages.map(c=><Comment key={c.id} c={c}/>)}{post.permalink&&<p><a className="text-link" href={post.permalink} target="_blank" rel="noreferrer">Open on Instagram</a></p>}</Card></div>:<Empty/>}</Page>
  }
  const rows=posts.filter(p=>(!format||p.format===format)&&p.caption.toLowerCase().includes(query.toLowerCase()))
  if (sort!=='Recent') rows.sort((a,b)=>(b[sort]??-1)-(a[sort]??-1))
  return <Page title="Posts" description="Browse content and drill into per-post performance." action={<Button onClick={d.sync} disabled={d.busy}>Sync posts</Button>}><Range range={range} setRange={setRange}/><div className="row filters"><Input label="Search captions" value={query} onChange={setQuery}/><Select label="Format" options={ [['','All formats'],...formats,['Other','Other']] } value={format} onChange={setFormat}/><Select label="Sort" options={ ['Recent',['ef','Highest E/F'],['reach','Highest reach'],['likes','Most likes']] } value={sort} onChange={setSort}/><Select label="View" options={['Grid','Table']} value={view} onChange={setView}/></div>
    {!rows.length?<Empty>No matching posts.</Empty>:view==='Grid'?<div className="post-grid">{rows.map(p=><PostCard key={p.id} post={p}/>)}</div>:<Table headers={['Post','Format','Date','Likes','Comments','Reach','Saves','Shares','E/F','Positive / Neutral / Negative']} rows={rows.map(p=>[<PostLink key={p.id} post={p}/>,p.format,p.date,...['likes','comments','reach','saves','shares'].map(k=>fmt(p[k])),pct(p.ef),Object.values(distribution(commentsFor(comments,[p]))).join(' / ')])}/>}
  </Page>
}
export function Engagement({a,d}) {
  const [i,setI]=useState({format:formats[0],day:'0',hour:'18',length:'120',tags:'4'})
  const [result,setResult]=useState(null)
  const set=(k)=>(v)=>{setI({...i,[k]:v});setResult(null)}
  const high=a.overall.rows.filter(p=>p.engagement!=null && p.engagement>=a.engagementMedian).length
  const low=a.overall.rows.filter(p=>p.engagement!=null && p.engagement<a.engagementMedian).length
  return <Page title="Engagement & formats" description={'E/F = (likes + comments) ÷ latest available followers × 100. Follower reference '+fmt(d.followers)+'.'}><div className="metrics"><Metric label="Average E/F" value={pct(a.overall.avg)} color="bg-purple"/><Metric label="Median E/F" value={pct(a.overall.median)} color="bg-lime"/><Metric label="Historical High / Low" value={high+' / '+low} color="bg-yellow"/></div><Card title="Format comparison"><Chart rows={a.byFormat} axis="group" series={fmtSeries}/><FormatTable rows={a.byFormat}/></Card><Card title="Engagement prediction"><p>Deterministic prototype. Historical posts at or above the median likes + comments are High.</p><form onSubmit={e=>{e.preventDefault();setResult(classify(a,i))}}><div className="row filters"><Select label="Format" options={formats} value={i.format} onChange={set('format')}/><Select label="Day" options={days.map((x,j)=>[j,x])} value={i.day} onChange={set('day')}/><Input label="Hour (PKT)" type="number" required min="0" max="23" value={i.hour} onChange={set('hour')}/><Input label="Caption characters" type="number" required min="0" max="2200" value={i.length} onChange={set('length')}/><Input label="Hashtags" type="number" required min="0" max="30" value={i.tags} onChange={set('tags')}/></div><Button type="submit" kind="lime">Classify engagement</Button></form>{result&&<div className="result" role="status"><strong>{result.label}</strong><ul>{result.reasons.map(x=><li key={x}>{x}</li>)}</ul></div>}</Card></Page>
}
function Comment({c}) {
  return <article className="comment"><div className="row"><strong>{c.user?'@'+c.user:'Comment'}</strong><span className={'badge mood-'+c.label}>{c.label}</span><time className="hint">{c.date}</time></div><p>{c.text}</p><small>{c.explanation}</small></article>
}
export function Sentiment({a,posts,comments,d}) {
  const [label,setLabel]=useState('')
  const [query,setQuery]=useState('')
  const [post,setPost]=useState('')
  const [text,setText]=useState('')
  const [result,setResult]=useState(null)
  const rows=comments.filter(c=>(!label||c.label===label)&&(!post||post===c.postId)&&c.text.toLowerCase().includes(query.toLowerCase()))
  return <Page title="Sentiment analysis" description={d.live?'Keyword-based prototype labels on available Instagram comments.':'Sample labels on Roman Urdu and English comments. Text analysis uses prototype keyword rules.'}><div className="cards-two"><Card title="Overall sentiment"><Mood value={a.mood}/></Card><Card title="Sentiment by week"><Chart rows={a.byWeek} axis="week" series={moodSeries}/></Card></div><Card title="Analyze text"><form onSubmit={e=>{e.preventDefault();if(text.trim())setResult(sentiment(text))}}><Field label="Roman Urdu or English comment"><textarea className="input" required maxLength={2000} value={text} onChange={e=>{setText(e.target.value);setResult(null)}}/></Field><Button type="submit" kind="lime">Analyze text</Button></form>{result&&<p role="status"><b>{result.label}</b> · {result.explanation}</p>}</Card><Card title="Comments"><div className="row filters"><Input label="Search comments" value={query} onChange={setQuery}/><Select label="Sentiment" value={label} onChange={setLabel} options={ [['','All'],...labels] }/><Select label="Post" value={post} onChange={setPost} options={ [['','All posts'],...posts.map(p=>[p.id,p.caption.slice(0,55)||p.id])] }/></div><Mood value={distribution(rows)}/>{rows.length?<div className="scroll-panel">{rows.map(c=><Comment c={c} key={c.id}/>)}</div>:<Empty>No matching comments.</Empty>}</Card></Page>
}
export function BestTime({a}) {
  const [day,setDay]=useState('')
  const [window,setWindow]=useState('')
  const filtered=a.slots.filter(s=>(day===''||s.day===+day)&&(window===''||s.window===+window))
  const best=filtered.filter(s=>s.eligible>=2).sort((x,y)=>y.median-x.median||y.eligible-x.eligible).slice(0,3)
  return <Page title="Best time to post" description="Pakistan Standard Time. Each window needs at least two posts with measurable E/F."><div className="row filters"><Select label="Day" options={ [['','All'],...days.map((x,i)=>[i,x])] } value={day} onChange={setDay}/><Select label="Window" options={ [['','All'],...windows.map((x,i)=>[i,x])] } value={window} onChange={setWindow}/></div><Card title="Weekly posting heatmap"><Table headers={['PKT',...windows]} rows={days.map((x,i)=>[x,...windows.map((_,j)=>{const s=filtered.find(z=>z.day===i&&z.window===j);return s?<span key={j} className={'heat '+(s.eligible>=2?'mood-Positive':'')} title={s.count+' posts'}>{pct(s.median)} <small>({s.eligible})</small></span>:'—'})])}/></Card><Card title="Recommended slots">{best.length?best.map((s,i)=><p key={s.group}><strong>{i+1}. {s.group} PKT</strong> · {pct(s.median)} median E/F across {s.eligible} posts. <Link to={'planner?slot='+s.day+'-'+s.window}>Plan a post</Link></p>):<Empty/>}</Card></Page>
}
export function Topics({a,posts,comments,d,niche=false}) {
  const [selected,setSelected]=useState('')
  const key=selected||(niche?(d.profile?.niche||'Lifestyle'):a.byTopic[0]?.group||'')
  const rows=posts.filter(p=>p.topic===key)
  const group=analytics(rows,commentsFor(comments,rows))
  const options=niche?niches:a.byTopic.map(x=>x.group)
  const best=group.byFormat.find(x=>x.median!=null)
  return <Page title={niche?'Niche analysis':'Topic clustering'} description="Content is grouped using caption keywords or labeled demo topics."><Select label={niche?'Niche':'Topic'} options={options.length?options:[['','No topics']]} value={key} onChange={setSelected}/>{!niche&&<Card title="Topics ranked by median E/F"><FormatTable rows={a.byTopic}/></Card>}<div className="cards-two"><Card title={key||'Topic performance'}><p>{rows.length} posts · {pct(group.overall.avg)} average E/F · {pct(group.overall.median)} median E/F</p><Mood value={group.mood}/><p>{best?'Try a '+best.group+' follow-up and compare it against the existing '+key+' posts.':'More measured posts are needed to recommend a format.'}</p>{niche&&<p>{d.live?'No authorized benchmark available.':'Synthetic demonstration benchmark: 3.0% median E/F. '+(group.overall.median==null?'No measured posts for comparison.':fmt(group.overall.median-3)+' percentage points relative to benchmark.')}</p>}<Link to={'ideas?topic='+encodeURIComponent(key)}>Explore content ideas</Link></Card><Card title="Representative captions">{rows.length?rows.slice(0,5).map(p=><p key={p.id}><PostLink post={p}/> · {pct(p.ef)}</p>):<Empty/>}</Card></div>{niche&&<Card title="Format patterns"><FormatTable rows={group.byFormat}/></Card>}</Page>
}
export function Recommendations({recs,d}) {
  return <Page title="Recommendations" description={(d.live?'Instagram data':'Demo data')+' · Rule-based recommendations. Historical patterns may not predict future performance.'}>{!recs.length?<Empty/>:<div className="cards-two">{recs.map(([title,why,action,route,rows])=><Card title={title} key={title}><p>{why}</p><p><b>Try next</b> · {action}</p><div className="row">{rows.slice(0,3).map(p=><PostLink key={p.id} post={p}/>)}</div><p><Link to={route}>View supporting analytics</Link></p></Card>)}</div>}</Page>
}
