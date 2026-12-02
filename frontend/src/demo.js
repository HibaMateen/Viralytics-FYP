import { addDays, dateKey, weekKey } from './analytics.js'

const subjects = [
  ['Food','Lahore chai trail','Three cups, one rainy evening. Save this chai stop for your next Lahore walk.','#LahoreChai #StreetEats'],
  ['Travel','Margalla trail','Early light on the Margalla trail. Pack water and start before the city wakes up.','#Margalla #PakistanTravel'],
  ['Fashion','Everyday kurta layers','One kurta, three ways to layer it for changing weather. Which outfit would you wear?','#KurtaStyle #Wardrobe'],
  ['Education','Study reset','My 20-minute study reset: one goal, a clean desk and a timer. Try it before your next exam.','#StudyTips #LearnWithMe'],
  ['Technology','Phone editing tips','A phone editing walkthrough for creators. Save the before-and-after settings.','#PhoneEditing #CreatorTools'],
  ['Beauty','Summer SPF routine','A simple SPF routine for humid afternoons. Tell me which steps you keep.','#SPFRoutine #BeautyPakistan'],
  ['Lifestyle','Slow morning routine','A slower morning: chai, a short walk and five quiet minutes before work.','#MorningRoutine #SlowLiving'],
]
const examples = [
  ['Positive','Yeh tip zabardast thi, tried it today!'],
  ['Positive','Loved this! Bohat helpful, thanks for sharing.'],
  ['Positive','Kamal ka edit, the pacing was great.'],
  ['Neutral','Yeh wali jagah ka address kya hai?'],
  ['Neutral','What time did you film this?'],
  ['Negative','Price bohat mehnga hai for this.'],
  ['Negative','Steps confusing thay, please explain again.'],
  ['Negative','Itna slow tha, end tak samajh nahi aya.'],
]
export function demoData(now = Date.now()) {
  const today = dateKey(now)
  const monday = weekKey(today)
  const profile = { username: 'mahiramakes', display_name: 'Mahira Khan', biography: 'Small joys and practical creator tips from Lahore, Pakistan.', niche: 'Lifestyle', followers_count: 8516, snapshot_at: new Date(now).toISOString(), profile_picture_url: '/demo-avatar.svg' }
  const posts = []
  const comments = []
  const slots = [[0,11],[1,19],[2,13],[3,19],[4,20],[4,12],[5,16],[6,18]]
  for (let w=0; w<6; w++) {
    slots.forEach(([day,hour],i) => {
      const date = addDays(monday, day - (w+1)*7)
      const [topic,title,body,tags] = subjects[(i+w)%subjects.length]
      const format = i%3
      const id = 'demo-' + w + '-' + i
      const momentum = w === 0 ? .62 : 1
      const likes = Math.round((125 + (i*73+w*41)%215 + (i===4 ? 185 : 0) + (format===0 ? 95 : 0))*momentum)
      const count = 11 + (i*7+w*3)%29
      posts.push({ ig_media_id:id, caption:title + ' — ' + body + ' ' + tags, topic,
        posted_at: date + 'T' + String(hour).padStart(2,'0') + ':00:00+05:00',
        thumbnail_url: '/demo-post.svg#' + topic.toLowerCase(),
        media_type:['VIDEO','CAROUSEL_ALBUM','IMAGE'][format], product_type: format===0 ? 'REELS' : 'FEED',
        like_count:likes, comments_count:count, reach:Math.round(likes*10.8+count*20), saved:Math.round(likes*.14), shares:Math.round(likes*.09),
      })
      for (let n=0;n<5;n++) {
        const index = w===0 && n>=3 ? 5 + ((i+n)%3) : (i + n + w*2)%examples.length
        const [label,value] = examples[index]
        comments.push({ ig_comment_id:id+'-'+n, ig_media_id:id, username:['noor.frames','ali.notes','sana.creates','zoya.pk','hamza.edits'][n], text:value, label, posted_at: date+'T21:00:00+05:00' })
      }
    })
  }
  const followers = Array.from({length:7},(_,i)=>({date:addDays(monday,(i-6)*7),followers:profile.followers_count-(6-i)*52}))
  return {profile, posts, comments, followers, asOf:today, referenceWeek:addDays(monday,-7)}
}
