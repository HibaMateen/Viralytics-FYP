import test from 'node:test'
import assert from 'node:assert/strict'
import {analytics, classify, commentsFor, makeAlerts, normalize, sentiment, weekly} from './src/analytics.js'
import {demoData} from './src/demo.js'
import {answer, generate, languages} from './src/studio.js'
import {csv,pdf} from './src/exports.js'

const sample=demoData(Date.parse('2026-11-26T00:00:00Z'))
const d=normalize(sample.profile,sample.posts,sample.comments)
const a=analytics(d.posts,d.comments)
const weeks=weekly(d.posts,d.comments,sample.referenceWeek)
test('demo totals, post E/F, formats, topics and slot eligibility agree',()=>{
  assert.equal(d.posts.length,48)
  assert.equal(d.followers,8516)
  for(const post of d.posts) assert.equal(post.ef,100*(post.likes+post.comments)/d.followers)
  for(const group of [a.byFormat,a.byTopic]) assert.equal(group.reduce((n,g)=>n+g.count,0),48)
  assert.equal(a.reach,sample.posts.reduce((n,p)=>n+p.reach,0))
  assert.equal(Object.values(a.mood).reduce((x,y)=>x+y,0),sample.comments.length)
  assert.equal(commentsFor(d.comments,[d.posts[0]]).length,5)
  assert.equal(a.topSlots.length,3)
  assert.ok(a.topSlots.every(x=>x.eligible>=2))
})
test('live gaps stay unavailable and weekly alerts are computed',()=>{
  const row={...sample.posts[0],like_count:null,reach:null}
  const live=normalize({followers_count:0},[row],[])
  assert.equal(live.posts[0].ef,null)
  assert.equal(analytics(live.posts,[]).reach,null)
  assert.equal(analytics(live.posts,[]).topSlots.length,0)
  assert.ok(makeAlerts(a,weeks,d.posts[0],sample.asOf).some(x=>x.id.endsWith('-drop')))
  assert.match(classify(a,{format:'Reel',day:0,hour:10,length:120,tags:2}).label,/^(High|Low)$/)
  assert.equal(sentiment('Yeh acha nahi but bohat mehnga').label,'Neutral')
  assert.equal(sentiment('not helpful').label,'Negative')
})
test('assistant, multilingual captions and exports use deterministic content',()=>{
  assert.match(answer('Which content format should I use?',a,weeks,'English').text,new RegExp(a.byFormat[0].group))
  assert.match(answer('best time',analytics([],[]),weekly([],[],sample.referenceWeek),'English').text,/insufficient/i)
  for(const language of languages) {
    const input={topic:'Chai',format:'Reel',tone:'Friendly',language,audience:'Lahore',length:'Medium',keywords:'Monsoon',niche:'Food'}
    const result=generate(input,0)
    assert.equal(result.items.length,3)
    assert.notEqual(result.items[0].caption,generate(input,1).items[0].caption)
    if(language==='Urdu') assert.match(result.items[0].caption,/\p{Script=Arabic}/u)
  }
  assert.match(csv([['=1+2','اردو']]),/"'=1\+2","اردو"/u)
  const file=pdf(['DEMONSTRATION DATA','8516 followers'])
  assert.match(file,/DEMONSTRATION DATA/)
  const start=Number(file.match(/startxref\n(\d+)/)[1])
  assert.equal(file.slice(start,start+4),'xref')
})
