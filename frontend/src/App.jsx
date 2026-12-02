import { useState } from 'react'
import { Activity, BarChart3, CalendarDays, Clock, FileText, Images, LayoutDashboard, MessageSquare, Settings, Sparkles, Upload, Bell, Hash, Layers, Target, Lightbulb } from 'lucide-react'
import { analytics, commentsFor, makeAlerts, recommendations, weekly } from './analytics.js'
import { Dashboard, Posts, Engagement, Sentiment, BestTime, Topics, Recommendations } from './AnalyticsPages.jsx'
import { Studio, Assistant } from './StudioPages.jsx'
import { Weekly, Alerts, Reports } from './ReportPages.jsx'
import { Planner } from './Planner.jsx'
import Composer from './Composer.jsx'
import { apiBase, liveAvailable, useProvider, useStored } from './provider.js'
import { languages } from './studio.js'
import { Button, Card, Empty, Link, Page, Select } from './ui.jsx'

const navigation=[
  ['Overview',[['','Dashboard',LayoutDashboard],['posts','Posts',Images]]],
  ['Analytics',[['engagement','Engagement',Activity],['sentiment','Sentiment',MessageSquare],['best-time','Best Time to Post',Clock],['topics','Topic Clustering',Layers],['niche','Niche Analysis',Target]]],
  ['AI Studio',[['recommendations','Recommendations',Lightbulb],['captions','Caption Generator',Sparkles],['ideas','Hashtags and Ideas',Hash],['assistant','Analytics Assistant',MessageSquare]]],
  ['Content Management',[['planner','Weekly Planner',CalendarDays],['upload','Upload and Schedule',Upload]]],
  ['Reports',[['weekly','Weekly Summary',BarChart3],['alerts','Performance Alerts',Bell],['reports','Reports and Media Kit',FileText]]],
  ['Account',[['settings','Settings',Settings]]],
]
const routes=new Set(navigation.flatMap(([,items])=>items.map(([key])=>key)))
function Account({d,local,update,onReset}) {
  const [confirm,setConfirm]=useState(false)
  return <Page title="Settings" description="Account connection, data mode and browser preferences."><div className="cards-two"><Card title="Instagram account"><p>{d.account?'@'+d.account.username+(d.account.active?' · Connected':' · Token expired'):'No Instagram account connected in this mode.'}</p>
    <div className="row">{liveAvailable&&<a className="btn btn--lime" href={apiBase+'/auth/login'}>{d.account?'Reconnect Instagram':'Connect Instagram'}</a>}{d.live?<><Button onClick={d.showDemo}>Use Demo Mode</Button>{d.account&&<Button onClick={d.disconnect}>Disconnect</Button>}</>:liveAvailable&&<Button onClick={d.showLive}>Use existing live session</Button>}</div>
    {!liveAvailable&&<p className="hint">Live Mode requires a configured backend URL.</p>}</Card><Card title="Preferences"><Select label="Preferred content language" options={languages} value={local.language||'English'} onChange={v=>update('language',v)}/><p>Analytics and planning use Pakistan Standard Time.</p>{!d.live&&<div className="row">{confirm?<><Button kind="yellow" onClick={()=>{onReset();setConfirm(false)}}>Confirm demo reset</Button><Button onClick={()=>setConfirm(false)}>Cancel</Button></>:<Button onClick={()=>setConfirm(true)}>Reset Demo</Button>}</div>}</Card></div></Page>
}
export default function App() {
  const d=useProvider()
  const [stored,setStored]=useStored('workspace',{})
  const [navOpen,setNavOpen]=useState(false)
  const [path,id]=location.pathname.split('/').filter(Boolean)
  const route=path||''
  const key=d.live?(d.account?'live:'+d.account.id:'live:disconnected'):'demo'
  const local=stored[key]||{}
  const update=(name,value)=>setStored(current=>({...current,[key]:{...current[key],[name]:value}}))
  const range=local.range||['','']
  const setRange=value=>update('range',value)
  const posts=d.posts.filter(p=>(!range[0]||p.date>=range[0])&&(!range[1]||p.date<=range[1]))
  const comments=commentsFor(d.comments,posts)
  const a=analytics(posts,comments)
  const weeks=weekly(d.posts,d.comments,d.referenceWeek)
  const recs=recommendations(a,weeks[0])
  const alerts=makeAlerts(analytics(d.posts,d.comments),weeks,d.posts[0],d.asOf).filter(x=>local.alerts?.[x.id]!=='dismissed')
  const props={d,a,posts,comments,range,setRange,recs,alerts,weeks,local,update}
  const pages={
    '':Dashboard,posts:Posts,engagement:Engagement,sentiment:Sentiment,'best-time':BestTime,topics:Topics,niche:Topics,
    recommendations:Recommendations,captions:Studio,ideas:Studio,assistant:Assistant,planner:Planner,
    upload:d.live?Composer:Planner,weekly:Weekly,alerts:Alerts,reports:Reports,settings:Account,
  }
  const Current=routes.has(route)?pages[route]:null
  let postId=null
  if (route==='posts'&&id) { try { postId=decodeURIComponent(id) } catch { postId=id } }
  const reset=()=>{setStored(current=>({...current,demo:{}}));d.setNotice('Demo workspace reset.')}
  return <div className="app workspace"><aside className="sidebar"><a className="brand" href="/">Viralytics</a><Button kind="lime" aria-expanded={navOpen} onClick={()=>setNavOpen(!navOpen)} className="btn mobile-menu">{navOpen?'Close menu':'Menu'}</Button><nav className={'nav '+(navOpen?'nav-open':'')} aria-label="Main navigation">{navigation.map(([group,items])=><details key={group} open={items.some(([name])=>name===route)||group==='Overview'}><summary>{group}</summary>{items.map(([name,label,Icon])=><a key={name} className={'nav-btn'+(name===route?' is-active':'')} href={'/'+name} aria-current={name===route?'page':undefined}><Icon size={16}/>{label}</a>)}</details>)}</nav></aside><main className="main workspace-main">
    <section className="profile"><div className="profile-main">{d.profile?.profile_picture_url&&<img className="avatar" src={d.profile.profile_picture_url} alt=""/>}<div><div className="row"><span className="profile-user">{d.profile?.display_name||d.profile?.username||'Viralytics'}</span><span className={'badge '+(d.live?'':'bg-lime')}>{d.live?'Live Mode':'Demo Mode'}</span></div><span className="profile-sync">{d.live?(d.account?.active?'Instagram connected':d.account?'Token expired':'Connect Instagram'):'Fictional Pakistani creator'+(d.demoSynced?' · Last demo sync '+d.demoSynced.toLocaleTimeString('en-PK',{timeZone:'Asia/Karachi'})+' PKT':'')}{d.live&&d.profile?.snapshot_at?' · Last sync '+new Date(d.profile.snapshot_at).toLocaleString('en-PK',{timeZone:'Asia/Karachi'})+' PKT':''}</span></div></div>
    <div className="row">{!d.live&&liveAvailable&&<a className="btn btn--lime" href={apiBase+'/auth/login'}>Connect Instagram</a>}<Link to="settings">Account settings</Link></div></section>
    {d.notice&&<div className="alert alert--warn" role="status">{d.notice}<Button onClick={()=>d.setNotice('')} aria-label="Dismiss message">×</Button></div>}
    {d.busy&&<div className="skeleton" role="status">Loading Instagram data…</div>}
    {d.live&&!d.account&&route!=='settings'?<Page title="Live workspace" description="Connect an Instagram account to view its data."><div className="row"><Link to="settings" button>Connection settings</Link><Button onClick={d.showDemo}>Use Demo Mode</Button></div></Page>:Current?<Current key={key+'/'+route} {...props} id={postId} niche={route==='niche'} ideas={route==='ideas'} upload={route==='upload'} onReset={reset}/>:<Page title="Page unavailable"><Empty><Link to="/">Return to Dashboard</Link></Empty></Page>}
  </main></div>
}
