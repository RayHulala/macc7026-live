import {renderResults} from './results.js?v=3'
const params = new URLSearchParams(location.search)
const view = params.get('view') || 'student'
const demoViews = {'demo-student':'student','demo-staff':'staff','demo-display':'display'}
const isDemo = Object.hasOwn(demoViews,view)
const mode = isDemo ? demoViews[view] : view
const activity = params.get('activity') || ''
const publicSite = ['rayhulala.github.io', 'ruishenzhang.com', 'www.ruishenzhang.com'].includes(location.hostname)
const work = document.querySelector('#work'), status = document.querySelector('#status'), title = document.querySelector('#title')
const rounds = await fetch('activities.json').then(r => r.json())
const byId = Object.fromEntries(rounds.map(r => [r.id,r]))
const groupNames = {blackrock:'BlackRock',games:'Dictator games',bids:'Share valuation'}
Object.assign(groupNames, {ferrari:'Ferrari',rebates:'Carbon rebates','maple-leaf':'Maple Leaf Foods',jetblue:'JetBlue',hkex:'HKEX','apple-rating':'Apple climate rating',calyx:'Calyx','apple-bond':'Apple green bond'})
const meetings = {
  dec06:['December 6','Purpose and values'], dec13:['December 13','Climate investment and carbon rebates'],
  dec15:['December 15','Stakeholder negotiation'], jan10:['January 10','Voluntary and mandatory disclosure'],
  jan12:['January 12','Measuring climate performance'], jan16:['January 16','Pricing a green bond']
}
const meetingOf=r=>r.session || 'dec06'
const requested=params.get('session')
const session=Object.hasOwn(meetings,requested)?requested:null
const demo = isDemo ? await import('./demo.js?v=2') : null
const selected = new Set()
let coldCalls=null
if(mode==='staff'){
  const [{makePanel},rubrics]=await Promise.all([import('./coldcalls.js?v=1'),fetch('probes.json').then(r=>r.json())])
  coldCalls=makePanel(rubrics,api,isDemo)
}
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
const participant = isDemo ? '' : store('macc7026.participant') || Array.from(crypto.getRandomValues(new Uint8Array(24)),v=>v.toString(16).padStart(2,'0')).join('')
if(!isDemo)store('macc7026.participant',participant)
document.body.dataset.view=mode
let cohort=null
let lastGoodStatus = '', disconnected = false, staffRound = ''
let staffKey = isDemo ? '' : sessionStorage.getItem('macc.staff') || ''
if (!isDemo && mode==='staff' && location.hash.startsWith('#key=')) {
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
  if(isDemo)return demo.room(byId[demo.roundId],path,body)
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
function caseInput(form,f) {
  const [key,label,kind,...options]=f
  if(kind==='group'||kind==='select'){
    const l=el('label',label), select=el('select')
    select.id=select.name=key;select.required=true;l.htmlFor=key
    const placeholder=el('option','Choose…');placeholder.value='';select.append(placeholder)
    const values=kind==='group'?[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']:options
    for(const value of values)select.append(el('option',value))
    form.append(l,select)
  }else if(kind==='decimal'||kind==='optionalScore'){
    const box=input(form,label,key,'','number')
    ;[box.min,box.max,box.step]=options;box.required=kind!=='optionalScore'
  }else if(kind==='short'){input(form,label,key).maxLength=120}
  else input(form,label,key,'',kind==='number'?'number':'area')
}
function studentCalculator(form,r,s){
  if(!['apple-rating','apple-bond'].includes(r.id))return
  const out=el('output',undefined,'calculation');out.setAttribute('aria-live','polite')
  const anchor=form.querySelector('label[for="reason"]')
  form.insertBefore(out,anchor)
  const update=()=>{
    const v=new FormData(form)
    if(r.id==='apple-rating'){
      const w=v.get('weight'),a=v.get('facility'),b=v.get('supply')
      if(!w||!form.elements.weight.validity.valid){out.textContent='Enter the facility weight to calculate your manufacturing weight and rating.';return}
      out.textContent='Manufacturing weight: '+(100-w)+'%'+(a&&b?' · Weighted score: '+((a*w+b*(100-w))/100).toFixed(2)+' / 5':'')
    }else{
      const a=v.get('conventional'),b=v.get('green')
      out.textContent=a&&b&&form.elements.green.validity.valid&&form.elements.conventional.validity.valid?
        'Yield concession: '+(100*(a-b)).toFixed(1)+' bp · '+(Number(a)>Number(b)?'You accept less yield on green.':Number(a)<Number(b)?'You require more yield on green.':'You require the same yield.'):'Enter both yields to see your bid against the conventional bond.'
    }
  }
  form.addEventListener('input',update);update()
}
function waiting(text) {work.replaceChildren();message(text)}
function student(s) {
  const r=byId[s.round]
  title.textContent=activity && groupNames[activity] ? groupNames[activity] : 'ESG and Capital Markets'
  if(!r || (session && meetingOf(r)!==session) || (activity && r.group!==activity))return waiting('Waiting for your instructor to open this activity.')
  title.textContent=r.title
  if(s.received && s.ownRating){
    const a=s.ownRating
    waiting('Response received. Keep this result for January 16.')
    const receipt=el('article');receipt.append(el('h2','Your Apple rating: '+a.score.toFixed(2)+' / 5'),
      el('p','Facilities: '+a.facility+' / 5 at '+a.weight+'%. Manufacturing: '+a.supply+' / 5 at '+(100-a.weight)+'%.'))
    work.append(receipt);return
  }
  if(s.received&&isDemo){
    waiting('Practice vote received.')
    const a=el('a','See my vote on the instructor dashboard','link');a.href='?view=demo-staff#respondents';work.append(a);return
  }
  if(s.received)return waiting('Response received. You can leave this page open for the next round.')
  if(!s.open)return waiting('This round is closed. The next prompt will appear here.')
  message(isDemo?'Use a practice name. Your vote stays in this browser.':'Your name is visible to the teaching team. Class results are displayed without names.')
  const form=el('form');form.append(el('p',r.prompt))
  input(form,'Name to call in class','name',isDemo?'':store('macc7026.name')||'')
  const branchOnly=r.id==='game-two' && !s.branch
  for(const f of r.fields) {
    if(r.id==='game-two' && f[0]==='own' && branchOnly)continue
    if(r.id==='game-two' && f[0]==='info' && s.branch){
      form.append(el('p',s.branch.payoffs || 'You chose to keep the other player’s payoffs hidden.','panel'));continue
    }
    if(f[2]==='choice')choice(form,f)
    else if(f[0]==='reportedScore'&&s.priorRating){
      const a=s.priorRating
      form.append(el('p','Your January 12 rating: '+a.score.toFixed(2)+' / 5. Facilities: '+a.facility+'/5 at '+a.weight+'%. Manufacturing: '+a.supply+'/5 at '+(100-a.weight)+'%.','calculation'))
    }else caseInput(form,f)
  }
  studentCalculator(form,r,s)
  const send=el('button',branchOnly?'Confirm information choice':'Submit response');form.append(send)
  const error=el('p','','error');error.setAttribute('role','alert');form.append(error)
  form.onsubmit=async e=>{
    e.preventDefault();const values=Object.fromEntries(new FormData(form)), name=values.name.trim()
    if(!name){error.textContent='Enter the name your instructor should use.';return}
    delete values.name;if(!isDemo)store('macc7026.name',name);send.disabled=true;busy=true
    try {
      if(branchOnly)await api('branch',{round:r.id,info:values.info})
      else await api('submit',{round:r.id,name,values})
      last='';generation++;busy=false;await refresh()
    }catch(e){error.textContent=e.message;send.disabled=false}finally{busy=false}
  }
  work.replaceChildren(form)
}
function showStaff(s) {
  if(staffRound!==s.round){selected.clear();filter='';cohort=null;staffRound=s.round}
  const r=byId[s.round]
  title.textContent='Classroom control'
  message(r ? r.title+' · '+(s.open?'Collecting':'Closed')+' · '+s.rows.length+' responses' : 'Ready to open the first round.')
  const controls=el('section',undefined,'panel'), select=el('select')
  const label=el('label','Select a round');label.htmlFor='round';select.id='round'
  for(const [id,[date,topic]] of Object.entries(meetings)){
    if(isDemo&&id!==meetingOf(r))continue
    const group=el('optgroup');group.label=date+' · '+topic
    for(const rr of rounds.filter(v=>meetingOf(v)===id&&(!isDemo||v.id===r.id))){const o=el('option',rr.title);o.value=rr.id;group.append(o)}
    select.append(group)
  }
  select.value=staffChoice || s.round || rounds[0].id
  select.onchange=()=>{staffChoice=select.value}
  async function act(path,body) {await api('staff/'+path,body);if(path==='open')selected.clear();last='';generation++;await refresh()}
  controls.append(label,select,button('Open selected round',()=>act('open',{round:select.value})))
  if(s.open)controls.append(button('Close voting',()=>act('close',{}),true))
  if(r && !s.open)controls.append(button('Release results',()=>act('release',{round:r.id,quotes:[...selected]})))
  if(s.display.round)controls.append(button('Hide results',()=>act('hide',{}),true))
  const link=el('a','Open projector page','link');link.href=isDemo?'?view=demo-display':'?view=display';if(!isDemo)link.target='_blank';link.rel='noopener';controls.append(link)
  work.replaceChildren(controls)
  if(!r)return
  coldCalls.mount(work)
  const summary=el('section');work.append(summary)
  const heading=el('h2',isDemo?'Named responses · practice room':'Named responses'), search=el('input');search.type='search';search.placeholder='Name, choice, reason, or “Switched”';search.value=filter;search.setAttribute('aria-label','Filter named responses')
  const roster=el('section',undefined,'roster')
  const filters=el('div',undefined,'cohorts'),list=el('section')
  heading.id='respondents'
  function choose(label,test){
    cohort={label,test};filter='';search.value='';rows();heading.scrollIntoView({behavior:'smooth',block:'start'})
  }
  for(const tag of (r.id==='bid-two'?['Raised','Unchanged','Lowered']:r.id==='blackrock-return'?['Switched','Held']:[])){
    filters.append(button(tag,()=>choose(tag,x=>x.movement===tag),true))
  }
  if(r.session){
    const primary=r.fields.find(f=>f[0]===r.primary)
    if(primary && ['choice','select'].includes(primary[2]))for(const v of primary.slice(3))filters.append(button(v,()=>choose(v,x=>x[r.primary]===v),true))
    if(['ferrari-board','calyx-final'].includes(r.id))filters.append(button('Switched',()=>choose('Switched',x=>x.movement==='Switched'),true))
    if(r.id==='apple-bond')for(const [label,fn] of [['Accepted less',x=>x.spread>0],['Same yield',x=>x.spread===0],['Required more',x=>x.spread<0]])filters.append(button(label,()=>choose(label,fn),true))
    if(r.id==='apple-rating')for(const [label,fn] of [['Below 3',x=>x.score<3],['4 or above',x=>x.score>=4]])filters.append(button(label,()=>choose(label,fn),true))
  }
  const badge=el('p',undefined,'filter-state')
  filters.append(button('Show everyone',()=>{cohort=null;filter='';search.value='';rows()},true))
  function rows() {
    list.replaceChildren()
    const filtered=s.rows.filter(row=>(!cohort||cohort.test(row))&&Object.values(row).join(' ').toLowerCase().includes(filter.toLowerCase()))
    badge.textContent=(cohort?cohort.label+' · ':'')+filtered.length+' matching responses'+(r.fields.some(f=>f[2]==='text')?' · Select up to two excerpts for the projector.':'')
    if(!filtered.length)return
    const table=el('table',undefined,'response-table'),head=table.createTHead().insertRow()
    for(const label of ['Student','Decision','Reasoning'])head.append(el('th',label))
    const body=table.createTBody()
    const labelVote=row=>row.a==='Yes'?(row.b==='Yes'?'Both funds':'Index only'):(row.b==='Yes'?'Climate only':'Neither fund')
    for(const row of filtered){
      const tr=body.insertRow();tr.insertCell().textContent=row.name
      const pos=tr.insertCell(),reasons=tr.insertCell()
      if(r.session){
        const primary=row[r.primary]
        pos.textContent=(row.previous?row.previous+' → ':'')+primary+(r.id==='apple-bond'?' bp':r.id==='apple-rating'?' / 5':'')
        for(const [k,label,kind] of r.fields.filter(f=>f[0]!==r.primary&&f[2]!=='text'&&f[0]!=='reportedScore')){
          if(row[k]!=null)pos.append(el('small',label+' · '+row[k]))
        }
        if(row.rating!=null)pos.append(el('small','January 12 score · '+row.rating+' ('+row.ratingSource+')'))
      }else if(row.a){
        const prior=['Both funds','Index only','Climate only','Neither fund'][row.priorBallot]
        pos.textContent=(prior?prior+' → ':'')+labelVote(row)
      }else if(row.bid!==undefined){
        pos.textContent=(row.priorBid!==undefined?'$'+row.priorBid.toFixed(2)+' → ':'')+'$'+row.bid.toFixed(2)
      }else if(row.info){pos.textContent=row.info+' · '+row.own}
      else pos.textContent=row.allocation || 'Client letters'
      if(row.movement)pos.append(el('small',row.movement))
      const fields=r.fields.filter(f=>f[2]==='text')
      if(!fields.length)reasons.textContent='—'
      for(const [k,label] of fields){
        const value=String(row[k])
        const check=el('input');check.type='checkbox';check.checked=selected.has(value)
        check.setAttribute('aria-label','Select excerpt from '+row.name+': '+value)
        const l=el('label',undefined,'excerpt-choice')
        l.append(check,el('span',(fields.length>1?label+' · ':'')+value));reasons.append(l)
        check.onchange=()=>{if(check.checked && selected.size===2){check.checked=false;message('Choose up to two excerpts.');return}
          if(check.checked)selected.add(value);else selected.delete(value)}
      }
    }
    list.append(table)
  }
  search.oninput=()=>{filter=search.value;rows()};rows();roster.append(heading,search,filters,badge,list);work.append(roster)
  if(isDemo){
    heading.after(el('p','Four fictional students have already voted. Add your practice vote to see it here.'))
    work.insertBefore(roster,summary)
  }
  renderResults(s.summary,summary,(i,j)=>{
    const labels=['Both','Index','Climate','Neither']
    choose(labels[i]+' → '+labels[j],row=>row.priorBallot===i && (row.a==='Yes'?0:2)+(row.b==='Yes'?0:1)===j)
  })
}
function staffLogin() {
  if(work.querySelector('#key'))return
  const form=el('form');const key=input(form,'Staff key from the classroom host','key');key.type='password'
  form.append(el('button','Open dashboard'))
  form.onsubmit=e=>{e.preventDefault();staffKey=key.value.trim();sessionStorage.setItem('macc.staff',staffKey);last='';refresh()}
  work.replaceChildren(form)
}
async function refresh() {
  if((!endpoint && !isDemo) || busy)return
  const current=++generation
  try {
    const s=await api(mode==='staff'?'staff/view':mode==='display'?'display':'mine')
    if(current!==generation || busy)return
    if(mode==='staff')coldCalls.update(s,byId[s.round])
    const signature=JSON.stringify(s)
    if(signature===last){if(disconnected)message(lastGoodStatus);disconnected=false;return}
    const focused=document.activeElement, prevSearch=focused?.type==='search', cursor=prevSearch?focused.selectionStart:null
    if(mode==='staff' && focused?.id==='round' && last)return
    last=signature
    if(mode==='staff') {showStaff(s);if(prevSearch){const box=work.querySelector('[type=search]');box?.focus();box?.setSelectionRange(cursor,cursor)}}
    else if(mode==='display'){title.textContent=byId[s.round]?.title || 'Class results';message(s.round?s.n+' responses in this round':'');work.replaceChildren();renderResults(s,work)}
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
  const card=el('article')
  card.append(el('h2',activity?'Activity opens in class':'Classroom activities'))
  const list=el('ul')
  for(const [id,[date,topic]] of Object.entries(meetings)){
    const relevant=rounds.filter(r=>meetingOf(r)===id&&(!activity||r.group===activity))
    if(!relevant.length || (session&&session!==id))continue
    const li=el('li');li.append(el('strong',date+' · '+topic),el('p',relevant.map(r=>r.stage||r.title).join(' / ')))
    if(!activity){const a=el('a','Explore sample results');a.href='?view=preview&session='+id;li.append(a)}
    list.append(li)
  }
  card.append(list);work.append(card)
}
async function preview(){
  const data=await fetch('rehearsal.json').then(r=>r.json())
  let active=session||'dec06'
  document.querySelector('#mode').textContent='Illustrative class results'
  const switcher=el('nav',undefined,'meeting-nav');switcher.setAttribute('aria-label','Teaching session')
  const nav=el('nav',undefined,'scene-nav'),stages=el('div',undefined,'stage-nav'),body=el('section')
  nav.setAttribute('aria-label','Activity');stages.setAttribute('aria-label','Activity round')
  const toolbar=el('div',undefined,'activity-toolbar');toolbar.append(nav,stages);work.replaceChildren(switcher,toolbar,body)
  const examples=el('nav',undefined,'demo-nav');examples.setAttribute('aria-label','JetBlue classroom examples')
  const studentLink=el('a','Try a student vote'),staffLink=el('a','Example instructor dashboard')
  studentLink.href='?view=demo-student';staffLink.href='?view=demo-staff'
  examples.append(el('span','JetBlue example'),studentLink,staffLink)
  work.insertBefore(examples,switcher)
  function show(id){
    const r=byId[id],d=data[id];active=meetingOf(r)
    const entries=rounds.filter(v=>meetingOf(v)===active), groups=[...new Set(entries.map(v=>v.group))]
    const oldTitle={blackrock:'The BlackRock vote',games:'The price of knowing',bids:'Pricing the charitable gift'}
    title.textContent=oldTitle[r.group]||r.title
    message(meetings[active].join('  /  '))
    switcher.replaceChildren();nav.replaceChildren();stages.replaceChildren();body.replaceChildren()
    for(const [key,[date,topic]] of Object.entries(meetings)){
      const a=el('a',date);a.href='?view=preview&session='+key;a.title=topic
      if(key===active)a.setAttribute('aria-current','page')
      switcher.append(a)
    }
    function activate(rr){
      const url=new URL(location.href);url.searchParams.set('session',active);url.searchParams.set('round',rr.id)
      history.replaceState(null,'',url);show(rr.id)
    }
    for(const group of groups){
      const subset=entries.filter(v=>v.group===group)
      const b=button(groupNames[group],()=>activate(active==='dec06'?subset[1]:subset[0]));b.setAttribute('aria-pressed',String(group===r.group));nav.append(b)
    }
    const oldStage={'blackrock-open':'Opening vote','blackrock-return':'Return vote','blackrock-letter':'Client letters','game-one':'Game I','game-two':'Game II','bid-one':'First bid','bid-two':'Second bid'}
    for(const rr of entries.filter(v=>v.group===r.group)){
      const b=button(rr.stage||oldStage[rr.id],()=>activate(rr));b.setAttribute('aria-pressed',String(rr===r));stages.append(b)
    }
    stages.append(el('span',d.n+' illustrative responses','sample-size'));renderResults(d,body)
  }
  const initial=byId[params.get('round')]
  show(initial&&meetingOf(initial)===active?initial.id:active==='dec06'?'blackrock-return':rounds.find(r=>meetingOf(r)===active).id)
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
if(isDemo){
  const labels={student:'Student vote',staff:'Instructor dashboard',display:'Projector'}
  document.querySelector('#mode').textContent='Practice room · '+labels[mode]
  const nav=el('nav',undefined,'demo-nav');nav.setAttribute('aria-label','Practice room')
  nav.append(el('span','JetBlue example'))
  for(const [key,label] of Object.entries(labels)){
    const a=el('a',label);a.href='?view=demo-'+key
    if(key===mode)a.setAttribute('aria-current','page')
    nav.append(a)
  }
  const reset=button('Reset example',async()=>{localStorage.removeItem(demo.storageKey);selected.clear();filter='';cohort=null;last='';await refresh()},true)
  nav.append(reset)
  work.before(nav)
  await refresh()
  if(mode==='staff'&&location.hash==='#respondents')document.getElementById('respondents')?.scrollIntoView()
  window.addEventListener('storage',e=>{if(e.key===demo.storageKey)refresh()})
}else if(mode==='preview'){await preview()} else {
await discover();await refresh()
let ticks=0
async function poll(){try{if(publicSite && (++ticks%6===0 || !endpoint))await discover();await refresh()}finally{setTimeout(poll,mode==='staff'?1500:3500+Math.random()*1300)}}
setTimeout(poll,mode==='staff'?1500:3500)

}
