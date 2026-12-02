import {fmt,pct} from './analytics.js'

export const languages=['English','Urdu','Roman Urdu','Mixed']
const voices={
  English:{
    hooks:['Try this approach to','Start here with','A practical guide to','One thing to change about','A closer look at','Make time for'],
    calls:['Save this for later.','Tell me what worked for you.','Send this to someone who needs it.'],
    detail:(i)=>'For '+i.audience+', here is a '+i.tone.toLowerCase()+' take from my '+i.niche.toLowerCase()+' notes. Start with one example and try it yourself.',
    ideas:['Show one before-and-after example','Answer a question you hear often','Share the mistakes you would avoid'],
  },
  Urdu:{
    hooks:['آج بات کرتے ہیں','یہ طریقہ آزمائیں','یہ مختصر رہنما ہے','ایک نئی کوشش','آئیے سیکھتے ہیں','ایک آسان آغاز'],
    calls:['بعد کے لیے محفوظ کریں۔','اپنی رائے بتائیں۔','کسی دوست کو بھیجیں۔'],
    detail:(i)=>i.audience+' کے لیے ایک آسان مثال سے آغاز کرتے ہیں۔ اسے خود آزما کر دیکھیں۔',
    ideas:['پہلے اور بعد کی مثال دکھائیں','ایک عام سوال کا جواب دیں','اپنی سیکھ بتائیں'],
  },
  'Roman Urdu':{
    hooks:['Aaj baat karte hain','Yeh tareeqa azmayein','Asaan guide','Ek naya idea','Chaliye seekhte hain','Yahan se shuru karein'],
    calls:['Baad ke liye save karein.','Apna tajurba batayein.','Kisi dost ko bhejein.'],
    detail:(i)=>i.audience+' ke liye ek asaan misaal se shuru karte hain. Phir khud azma kar dekhein.',
    ideas:['Pehle aur baad ki misaal dikhayein','Aam sawal ka jawab dein','Apni seekh share karein'],
  },
  Mixed:{
    hooks:['Quick tip, aaj try karein','Yeh approach save karein','Aaj ka breakdown','Ek fresh take','Chaliye start karte hain','An easy idea, azma kar dekhein'],
    calls:['Save karein for later.','Comments mein tell me what worked.','Share karein with a friend.'],
    detail:(i)=>i.audience+' ke liye ek simple example. Try it once, phir apna experience share karein.',
    ideas:['Before aur after compare karein','Answer one common sawal','Share three cheezein you learned'],
  },
}
const tag = (x) => '#'+String(x).replace(/[^\p{L}\p{N}]+/gu,'').slice(0,35)
export function generate(input, round=0, history) {
  const voice=voices[input.language] || voices.English
  const terms=input.keywords.split(/[,;]/).map(x=>x.trim()).filter(Boolean).slice(0,4)
  const tags=[...new Set([input.topic,input.niche,input.format,...terms].map(tag))].filter(x=>x.length>1)
  const formatHook={Reel:'🎬',Carousel:'▦','Static Post':'▣'}[input.format] || '✦'
  return {
    tags,
    reason:input.tone+' · '+input.format+' · '+input.language+' · '+input.audience+(history?.group?' · strongest measured format: '+history.group:''),
    items:Array.from({length:3},(_,i)=>{
      const hook=formatHook+' '+voice.hooks[(round*3+i+(input.tone==='Bold'?1:input.tone==='Helpful'?2:0))%voice.hooks.length]+' · '+input.topic
      const cta=voice.calls[(i+round)%3]
      const caption=[hook,input.length!=='Short'&&voice.detail(input),input.length==='Long'&&voice.ideas[i]+'.',terms.length>0&&terms.join(' · '),cta].filter(Boolean).join('\n')
      return {hook,cta,caption,idea:voice.ideas[i]+' · '+input.topic}
    }),
  }
}

export const questions=['Which post performed best?','What is my best posting time?','Why did my engagement decrease?','Which content format should I use?','What is my audience sentiment?','What should I post next?','Summarize my weekly performance.']
export function answer(question, a, [week, previous], language) {
  const q=question.toLowerCase()
  const format=a.byFormat.find(x=>x.median!=null)
  const top=a.ranked[0]
  const slot=a.topSlots[0]
  const total=Object.values(a.mood).reduce((x,y)=>x+y,0)
  const shift=week.engagement!=null&&previous.engagement>0?(week.engagement-previous.engagement)/previous.engagement*100:null
  const route = /time|waqt|وقت/.test(q)?'best-time':/decreas|drop|decline|kam|کمی/.test(q)?'weekly':/format|فارمیٹ/.test(q)?'engagement':/sentiment|audience|جذبات/.test(q)?'sentiment':/next|idea|agla|اگلا/.test(q)?'ideas':/week|summary|ہفت/.test(q)?'weekly':/best|top|بہترین/.test(q)?'posts':''
  const variants={
    'best-time':slot&&[slot.group+' PKT · '+pct(slot.median)+' median E/F across '+slot.eligible+' posts.',slot.group+' · '+pct(slot.median)+' میڈین شرح، '+slot.eligible+' پوسٹس',slot.group+' PKT par '+slot.eligible+' posts ka median E/F '+pct(slot.median)+' tha.'],
    engagement:format&&[format.group+' leads with '+pct(format.median)+' median E/F across '+format.eligible+' measured posts.',format.group+' کی میڈین شرح '+pct(format.median)+' رہی۔',format.group+' ka median E/F '+pct(format.median)+' tha.'],
    sentiment:total&&['Observed comments: '+a.mood.Positive+' positive, '+a.mood.Neutral+' neutral, '+a.mood.Negative+' negative.','مثبت '+a.mood.Positive+'، غیر جانبدار '+a.mood.Neutral+'، منفی '+a.mood.Negative,'Comments mein '+a.mood.Positive+' positive, '+a.mood.Neutral+' neutral aur '+a.mood.Negative+' negative labels hain.'],
    ideas:top&&['Try a '+(format?.group||top.format)+' follow-up about '+top.topic+'. The strongest post reached '+pct(top.ef)+' E/F.',top.topic+' پر ایک نئی پوسٹ آزمائیں۔','Agli post '+top.topic+' par azmayein; top E/F '+pct(top.ef)+' tha.'],
    weekly:week.rows.length&&(/decreas|drop|decline|kam|کمی/.test(q)?
      shift!=null&&['Engagement changed '+pct(shift)+'. Posts: '+previous.rows.length+' → '+week.rows.length+'. These totals cannot establish a cause.','انگیجمنٹ میں '+pct(shift)+' تبدیلی ہوئی۔ وجہ معلوم نہیں۔','Engagement '+pct(shift)+' badli. Data se wajah maloom nahi.']:
      [week.start+' · '+week.rows.length+' posts, '+fmt(week.engagement)+' likes + comments and '+fmt(week.reach)+' reach.',week.start+' · '+week.rows.length+' پوسٹس، رسائی '+fmt(week.reach),week.start+' ke haftay mein '+week.rows.length+' posts aur reach '+fmt(week.reach)+'.']),
    posts:top&&[top.caption+' · '+pct(top.ef)+' E/F.', 'بہترین پوسٹ · '+top.caption+' · '+pct(top.ef)+' E/F',top.caption+' sab se aage thi · '+pct(top.ef)+' E/F.'],
  }
  const index=language==='Urdu'?1:language==='English'?0:2
  return { text:variants[route]?.[index] || (index===1?'اس سوال کے لیے کافی ڈیٹا دستیاب نہیں۔':index===2?'Is sawal ke liye kafi data nahi.':route?'There is insufficient data to answer that.':'Try a suggested analytics question.'), route:route==='posts'&&top?'posts/'+encodeURIComponent(top.id):route }
}
