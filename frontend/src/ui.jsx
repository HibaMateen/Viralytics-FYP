import { Link as LinkIcon } from 'lucide-react'
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, XAxis, YAxis, Tooltip, Legend } from 'recharts'
import { fmt, labels, pct } from './analytics.js'

const postRoute = (p) => '/posts/' + encodeURIComponent(p.id)
export const Empty = ({children = 'Insufficient data for this view.'}) => <div className="empty">{children}</div>
export function Page({title,description,action,children}) {
  return <><header className="page-head"><div><h1 className="page-title">{title}</h1><p className="page-sub">{description}</p></div>{action}</header>{children}</>
}
export function Card({title,children,color=''}) {
  return <section className={'card '+color}>{title && <h2 className="card-title">{title}</h2>}{children}</section>
}
export function Button({children,kind='',...props}) {
  return <button type="button" className={'btn '+(kind ? 'btn--'+kind : '')} {...props}>{children}</button>
}
export function Link({to,children,button=false}) {
  return <a className={button ? 'btn btn--lime' : 'text-link'} href={to.startsWith('/') ? to : '/'+to}>{children}</a>
}
export function Field({label,children}) {
  return <label className="control"><span className="field-label">{label}</span>{children}</label>
}
export function Select({label,options,value,onChange}) {
  return <Field label={label}><select className="input" value={value} onChange={e=>onChange(e.target.value)}>{options.map(option => {
    const [id,name] = Array.isArray(option) ? option : [option,option]
    return <option key={id} value={id}>{name}</option>
  })}</select></Field>
}
export function Input({label,value,onChange,...props}) {
  return <Field label={label}><input className="input" value={value} onChange={e=>onChange(e.target.value)} {...props}/></Field>
}
export function Metric({label,value,color=''}) {
  return <div className={'card '+color}><div className="stat-label">{label}</div><div className="stat-value">{value}</div></div>
}
export function Mood({value}) {
  const n = labels.reduce((s,k)=>s+value[k],0)
  if (!n) return <Empty>No comments available.</Empty>
  return <div className="mood"><div className="mood-bar" aria-hidden="true">{labels.map(k=><span key={k} className={'mood-'+k} style={{flex:value[k]}}/>)}</div><div className="row">{labels.map(k=><span className={'badge mood-'+k} key={k}>{k} {value[k]} · {pct(100*value[k]/n)}</span>)}</div></div>
}
export function Chart({rows,axis,series}) {
  if (!rows.some(r=>series.some(([key])=>r[key]!=null))) return <Empty/>
  return <div className="chart"><ResponsiveContainer width="100%" height={238}><BarChart data={rows}><CartesianGrid strokeDasharray="4 4" vertical={false}/><XAxis dataKey={axis} tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip formatter={v=>fmt(v)}/>{series.length>1 && <Legend/>}{series.map(([key,name,color])=><Bar key={key} dataKey={key} name={name} fill={color} stroke="#111" strokeWidth={1}/>)}</BarChart></ResponsiveContainer></div>
}
export function Table({headers,rows}) {
  return <div className="table-wrap"><table><thead><tr>{headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>
}
export function PostLink({post}) { return <Link to={postRoute(post)}>{post.caption.split(' — ')[0].slice(0,75) || post.format}</Link> }
export function PostCard({post}) {
  return <article className="post-card"><a href={postRoute(post)} aria-label={'View post: '+(post.caption.slice(0,65)||post.format)}>
    {post.image ? <img className="post-thumb" src={post.image} alt="" loading="lazy" onError={e=>{e.currentTarget.hidden=true}}/> : <div className="post-fallback"><LinkIcon/></div>}</a>
    <div className="post-body"><div className="post-meta"><span className="badge">{post.format}</span><time>{post.date}</time></div><p className="clamp">{post.caption || 'No caption'}</p><PostLink post={post}/><div className="post-stats">{[['Likes',post.likes],['Comments',post.comments],['Reach',post.reach],['Saves',post.saves],['Shares',post.shares],['E/F',pct(post.ef)]].map(([k,v])=><div className="post-stat" key={k}><b>{typeof v==='string'?v:fmt(v)}</b><span>{k}</span></div>)}</div></div>
  </article>
}
export function Range({range,setRange}) {
  return <div className="row range"><Input label="From (PKT)" type="date" value={range[0]} onChange={v=>setRange([v,range[1]])}/><Input label="Through (PKT)" type="date" value={range[1]} onChange={v=>setRange([range[0],v])}/><Button onClick={()=>setRange(['',''])}>All dates</Button></div>
}
