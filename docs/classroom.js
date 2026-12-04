const params = new URLSearchParams(location.search)
const mode = params.get('view') || 'student'
const activity = params.get('activity') || ''
const publicSite = ['rayhulala.github.io', 'ruishenzhang.com', 'www.ruishenzhang.com'].includes(location.hostname)
const work = document.querySelector('#work'), status = document.querySelector('#status'), title = document.querySelector('#title')
const rounds = await fetch('activities.json').then(r => r.json())
const byId = Object.fromEntries(rounds.map(r => [r.id,r]))
const groupNames = {blackrock:'BlackRock',games:'Dictator games',bids:'Share valuation'}
const selected = new Set()
let endpoint = publicSite ? '' : location.origin, last = '', busy = false, filter = '', staffChoice = '', generation = 0
function el(tag, text, cls) {
  const e = document.createElement(tag)
  if (text !== undefined) e.textContent = text
  if (cls) e.className = cls
  return e
}
function store(key, value) {
  try { if (value !== undefined) localStorage.setItem(key,value); return localStorage.getItem(key) } catch { return null }
}
const participant = store('macc7026.participant') || Array.from(crypto.getRandomValues(new Uint8Array(24)),v=>v.toString(16).padStart(2,'0')).join('')
store('macc7026.participant',participant)
let lastGoodStatus = '', disconnected = false, staffRound = ''
let staffKey = sessionStorage.getItem('macc.staff') || ''
if (mode==='staff' && location.hash.startsWith('#key=')) {
  staffKey = location.hash.slice(5)
  sessionStorage.setItem('macc.staff',staffKey)
  history.replaceState(null,'',location.pathname+location.search)
}
document.querySelector('#mode').textContent = ({staff:'Instructor dashboard',display:'Class display'})[mode] || 'Student response'
function message(s) {status.textContent=s}
function button(label,fn,secondary=false) {
  const b=el('button',label,secondary?'secondary':''); b.type='button'
  b.onclick=async()=>{b.disabled=true; try{await fn()}catch(e){message(e.message)}finally{b.disabled=false}}
  return b
}
async function api(path,body) {
  const headers = {}
  if(path.startsWith('staff/')) headers['X-Staff']=staffKey
  if(['mine','submit','branch'].includes(path)) headers['X-Participant']=participant
  const init={headers,cache:'no-store',signal:AbortSignal.timeout(12000)}
  if(body!==undefined){init.method='POST';headers['Content-Type']='application/json';init.body=JSON.stringify(body)}
  const response=await fetch(endpoint+'/api/'+path,init)
  const result=await response.json()
  if(!response.ok) throw new Error(result.error || 'Please retry.')
  return result
}
function input(form,label,id,value='',kind='text') {
  const text=el('label',label); text.htmlFor=id; form.append(text)
  const e=el(kind==='area'?'textarea':'input')
  e.id=id;e.name=id;e.required=true;e.maxLength=id==='name'?80:800
  if(kind==='number'){e.type='number';e.step='.01';e.min='0';e.max='999999999.99';e.inputMode='decimal'}
  e.value=value;form.append(e);return e
}
function choice(form,field) {
  const [id,label,,...opts]=field, group=el('fieldset')
  group.append(el('legend',label))
  for(const option of opts){const l=el('label',undefined,'choice'), radio=el('input');radio.type='radio';radio.name=id;radio.value=option;radio.required=true;l.append(radio,document.createTextNode(option));group.append(l)}
  form.append(group)
}
function waiting(text) {work.replaceChildren();message(text)}
function student(s) {
  const r=byId[s.round]
  title.textContent=activity && groupNames[activity] ? groupNames[activity] : 'ESG and Capital Markets'
  if(!r || (activity && r.group!==activity))return waiting('Waiting for your instructor to open this activity.')
  title.textContent=r.title
  if(s.received)return waiting('Response received. You can leave this page open for the next round.')
  if(!s.open)return waiting('This round is closed. The next prompt will appear here.')
  message('Your name is visible to the teaching team. Class results are displayed without names.')
  const form=el('form');form.append(el('p',r.prompt))
  input(form,'Name to call in class','name',store('macc7026.name')||'')
  const branchOnly=r.id==='game-two' && !s.branch
  for(const f of r.fields) {
    if(r.id==='game-two' && f[0]==='own' && branchOnly)continue
    if(r.id==='game-two' && f[0]==='info' && s.branch){
      form.append(el('p',s.branch.payoffs || 'You chose to keep the other player’s payoffs hidden.','panel'));continue
    }
    if(f[2]==='choice')choice(form,f)
    else input(form,f[1],f[0],'',f[2]==='number'?'number':'area')
  }
  const send=el('button',branchOnly?'Confirm information choice':'Submit response');form.append(send)
  const error=el('p','','error');error.setAttribute('role','alert');form.append(error)
  form.onsubmit=async e=>{
    e.preventDefault();const values=Object.fromEntries(new FormData(form)), name=values.name.trim()
    if(!name){error.textContent='Enter the name your instructor should use.';return}
    delete values.name;store('macc7026.name',name);send.disabled=true;busy=true
    try {
      if(branchOnly)await api('branch',{round:r.id,info:values.info})
      else await api('submit',{round:r.id,name,values})
      last='';generation++;busy=false;await refresh()
    }catch(e){error.textContent=e.message;send.disabled=false}finally{busy=false}
  }
  work.replaceChildren(form)
}
function draw(d,parent) {
  if(!d.round){parent.append(el('p','Waiting for the instructor to release results.'));return}
  if(d.note)parent.append(el('p',d.note,'panel'))
  const charts=el('div',undefined,'compare')
  const maximum=Math.max(1,...d.charts.flatMap(c=>Object.values(c.counts)))
  for(const c of d.charts) {
    const card=el('article');card.append(el('h2',c.title))
    for(const [label,count] of Object.entries(c.counts)) {
      const row=el('div',undefined,'chart'),track=el('div',undefined,'track'),bar=el('div',undefined,'bar')
      bar.style.width=(100*count/maximum)+'%';track.append(bar);row.append(el('span',label),track,el('b',String(count)));card.append(row)
    }
    charts.append(card)
  }
  parent.append(charts)
  for(const q of d.quotes||[])parent.append(el('article',q,'quote'))
}
function showStaff(s) {
  if(staffRound!==s.round){selected.clear();filter='';staffRound=s.round}
  const r=byId[s.round]
  title.textContent='Classroom control'
  message(r ? r.title+' · '+(s.open?'Collecting':'Closed')+' · '+s.rows.length+' responses' : 'Ready to open the first round.')
  const controls=el('section',undefined,'panel'), select=el('select')
  const label=el('label','Select a round');label.htmlFor='round';select.id='round'
  for(const rr of rounds){const o=el('option',rr.title);o.value=rr.id;select.append(o)}
  select.value=staffChoice || s.round || rounds[0].id
  select.onchange=()=>{staffChoice=select.value}
  async function act(path,body) {await api('staff/'+path,body);selected.clear();last='';generation++;await refresh()}
  controls.append(label,select,button('Open selected round',()=>act('open',{round:select.value})))
  if(s.open)controls.append(button('Close voting',()=>act('close',{}),true))
  if(r && !s.open)controls.append(button('Release results',()=>act('release',{round:r.id,quotes:[...selected]})))
  if(s.display.round)controls.append(button('Hide results',()=>act('hide',{}),true))
  const link=el('a','Open projector page','link');link.href='?view=display';link.target='_blank';link.rel='noopener';controls.append(link)
  work.replaceChildren(controls)
  if(!r)return
  const summary=el('section');draw(s.summary,summary);work.append(summary)
  const heading=el('h2','Named responses'), search=el('input');search.type='search';search.placeholder='Name, choice, reason, or “Switched”';search.value=filter;search.setAttribute('aria-label','Filter named responses')
  const list=el('section')
  function rows() {
    list.replaceChildren()
    const filtered=s.rows.filter(row=>Object.values(row).join(' ').toLowerCase().includes(filter.toLowerCase()))
    for(const row of filtered){
      const card=el('article');card.append(el('h2',row.name+(row.movement?' · '+row.movement:'')))
      for(const [k,label,kind] of r.fields){
        const value=String(row[k]);card.append(el('p',label+' — '+value))
        if(kind==='text'){
          const check=el('input');check.type='checkbox';check.checked=selected.has(value)
          const l=el('label',undefined,'choice');l.append(check,document.createTextNode('Select excerpt for display'))
          check.onchange=()=>{if(check.checked && selected.size===2){check.checked=false;message('Choose up to two excerpts.');return}
            if(check.checked)selected.add(value);else selected.delete(value)}
          card.append(l)
        }
      }list.append(card)
    }
  }
  search.oninput=()=>{filter=search.value;rows()};rows();work.append(heading,search,list)
}
function staffLogin() {
  if(work.querySelector('#key'))return
  const form=el('form');const key=input(form,'Staff key from the classroom host','key');key.type='password'
  form.append(el('button','Open dashboard'))
  form.onsubmit=e=>{e.preventDefault();staffKey=key.value.trim();sessionStorage.setItem('macc.staff',staffKey);last='';refresh()}
  work.replaceChildren(form)
}
async function refresh() {
  if(!endpoint || busy)return
  const current=++generation
  try {
    const s=await api(mode==='staff'?'staff/view':mode==='display'?'display':'mine')
    if(current!==generation || busy)return
    const signature=JSON.stringify(s)
    if(signature===last){if(disconnected)message(lastGoodStatus);disconnected=false;return}
    const focused=document.activeElement, prevSearch=focused?.type==='search', cursor=prevSearch?focused.selectionStart:null
    if(mode==='staff' && focused?.id==='round' && last)return
    last=signature
    if(mode==='staff') {showStaff(s);if(prevSearch){const box=work.querySelector('[type=search]');box?.focus();box?.setSelectionRange(cursor,cursor)}}
    else if(mode==='display'){title.textContent=byId[s.round]?.title || 'Class results';message(s.round?s.n+' responses in this round':'');work.replaceChildren();draw(s,work)}
    else student(s)
    lastGoodStatus=status.textContent;disconnected=false
  } catch(e){
    if(current!==generation)return
    message(e.message.includes('staff key')?e.message:'Connection interrupted. Your form stays here while we reconnect.')
    disconnected=true
    if(mode==='staff'&&e.message.includes('staff key')){last='';staffLogin()}
  }
}
function offline(){
  title.textContent=groupNames[activity] || 'ESG and Capital Markets'
  work.replaceChildren()
  const card=el('article');card.append(el('h2',activity?'Activity opens in class':'December 6 · Purpose and values'))
  const list=el('ul')
  const lines={blackrock:'BlackRock — vote for each fund, then revisit your decision.',games:'Dictator games — choose an allocation and whether to reveal the payoffs.',bids:'Share valuation — bid under two donation conditions.'}
  for(const [key,line] of Object.entries(lines)){if(!activity || activity===key)list.append(el('li',line))}
  card.append(list);work.append(card)
}
function preview(){
  document.querySelector('#mode').textContent='Projector rehearsal'
  title.textContent='Class results'
  message('Illustrative responses. Choose a discussion to preview the display.')
  const examples=[
    {round:'blackrock-return',n:12,note:'4 of 12 matched students changed at least one vote.',charts:[
     {title:'Opening vote · A / B',counts:{'Yes / Yes':5,'Yes / No':1,'No / Yes':4,'No / No':2}},
     {title:'Return vote · A / B',counts:{'Yes / Yes':3,'Yes / No':1,'No / Yes':7,'No / No':1}}],
      quotes:['For the index fund I would first ask whether energy savings cover the cost.','Fund B’s clients authorised a financial cost. I would ask how large the emissions reduction is.']},
    {round:'game-two',n:12,charts:[{title:'Information choice',counts:{'Reveal payoffs':7,'Keep hidden':5}},{title:'My payoff',counts:{'$60':8,'$50':4}}]},
    {round:'bid-two',n:12,charts:[{title:'Unconditional gift',counts:{'Below $0.60':1,'$0.60':6,'$0.61–0.99':4,'$1.00':1,'Above $1.00':0}},
     {title:'Conditional gift',counts:{'Below $0.60':0,'$0.60':3,'$0.61–0.99':5,'$1.00':4,'Above $1.00':0}}]}]
  const tabs=el('section'),body=el('section');work.replaceChildren(tabs,body)
  function show(i){body.replaceChildren();draw(examples[i],body);Array.from(tabs.children).forEach((b,j)=>{b.className=i===j?'':'secondary';b.setAttribute('aria-pressed',String(i===j))})}
  ;['BlackRock votes','Dictator game II','Share bids'].forEach((t,i)=>tabs.append(button(t,()=>show(i))))
  show(0)
}
async function discover(){
  if(!publicSite)return
  try {
    const r=await fetch('./room.json?t='+Math.floor(Date.now()/10000),{cache:'no-store',signal:AbortSignal.timeout(8000)})
    const room=await r.json()
    const next=room.expires>Date.now()/1000 ? room.endpoint : ''
    if (next && /^http:\/\/(?:10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+):17026$/.test(next)) {
      endpoint='';last='';message('Join the same classroom Wi-Fi as your instructor, then open the local room.')
      const link=el('a','Open classroom on Wi-Fi','link');link.href=next+'/'+location.search
      work.replaceChildren(link);return
    }
    if(next && /^https:\/\/[a-z0-9.-]+$/.test(next)){if(endpoint!==next){endpoint=next;last=''}return}
    if(endpoint){endpoint='';work.replaceChildren();last=''}
    offline();message('The classroom host is offline. Leave this page open while your instructor starts the room.')
  }catch{if(!endpoint)message('Looking for the classroom host. This page will reconnect automatically.')}
}
if(mode==='preview'){preview()} else {
await discover();await refresh()
let ticks=0
async function poll(){try{if(publicSite && (++ticks%6===0 || !endpoint))await discover();await refresh()}finally{setTimeout(poll,3500+Math.random()*1300)}}
setTimeout(poll,3500)

}
