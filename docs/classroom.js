import {renderResults} from './results.js?v=2'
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
document.body.dataset.view=mode
let cohort=null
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
function showStaff(s) {
  if(staffRound!==s.round){selected.clear();filter='';cohort=null;staffRound=s.round}
  const r=byId[s.round]
  title.textContent='Classroom control'
  message(r ? r.title+' · '+(s.open?'Collecting':'Closed')+' · '+s.rows.length+' responses' : 'Ready to open the first round.')
  const controls=el('section',undefined,'panel'), select=el('select')
  const label=el('label','Select a round');label.htmlFor='round';select.id='round'
  for(const rr of rounds){const o=el('option',rr.title);o.value=rr.id;select.append(o)}
  select.value=staffChoice || s.round || rounds[0].id
  select.onchange=()=>{staffChoice=select.value}
  async function act(path,body) {await api('staff/'+path,body);if(path==='open')selected.clear();last='';generation++;await refresh()}
  controls.append(label,select,button('Open selected round',()=>act('open',{round:select.value})))
  if(s.open)controls.append(button('Close voting',()=>act('close',{}),true))
  if(r && !s.open)controls.append(button('Release results',()=>act('release',{round:r.id,quotes:[...selected]})))
  if(s.display.round)controls.append(button('Hide results',()=>act('hide',{}),true))
  const link=el('a','Open projector page','link');link.href='?view=display';link.target='_blank';link.rel='noopener';controls.append(link)
  work.replaceChildren(controls)
  if(!r)return
  const summary=el('section');work.append(summary)
  const heading=el('h2','Named responses'), search=el('input');search.type='search';search.placeholder='Name, choice, reason, or “Switched”';search.value=filter;search.setAttribute('aria-label','Filter named responses')
  const roster=el('section',undefined,'roster')
  const filters=el('div',undefined,'cohorts'),list=el('section')
  heading.id='respondents'
  function choose(label,test){
    cohort={label,test};filter='';search.value='';rows();heading.scrollIntoView({behavior:'smooth',block:'start'})
  }
  for(const tag of (r.id==='bid-two'?['Raised','Unchanged','Lowered']:r.id==='blackrock-return'?['Switched','Held']:[])){
    filters.append(button(tag,()=>choose(tag,x=>x.movement===tag),true))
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
      if(row.a){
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
  const card=el('article');card.append(el('h2',activity?'Activity opens in class':'December 6 · Purpose and values'))
  const list=el('ul')
  const lines={blackrock:'BlackRock — vote for each fund, then revisit your decision.',games:'Dictator games — choose an allocation and whether to reveal the payoffs.',bids:'Share valuation — bid under two donation conditions.'}
  for(const [key,line] of Object.entries(lines)){if(!activity || activity===key)list.append(el('li',line))}
  card.append(list);work.append(card)
}
async function preview(){
  const data=await fetch('rehearsal.json').then(r=>r.json())
  const scenes=[
    {name:'BlackRock', title:'The BlackRock vote', rounds:['blackrock-open','blackrock-return','blackrock-letter'],labels:['Opening vote','Return vote','Client letters'],start:1},
    {name:'Dictator games',title:'The price of knowing',rounds:['game-one','game-two'],labels:['Game I','Game II'],start:1},
    {name:'Share valuation',title:'Pricing the charitable gift',rounds:['bid-one','bid-two'],labels:['First bid','Second bid'],start:1}
  ]
  document.querySelector('#mode').textContent='Illustrative class results'
  const nav=el('nav',undefined,'scene-nav'),stages=el('div',undefined,'stage-nav'),body=el('section')
  nav.setAttribute('aria-label','Activity');stages.setAttribute('aria-label','Activity round')
  const toolbar=el('div',undefined,'activity-toolbar');toolbar.append(nav,stages);work.replaceChildren(toolbar,body)
  function show(i,k){
    const scene=scenes[i], d=data[scene.rounds[k]]
    title.textContent=scene.title
    message('December 6  /  Purpose and values')
    nav.replaceChildren();stages.replaceChildren();body.replaceChildren()
    scenes.forEach((v,j)=>{const b=button(v.name,()=>show(j,v.start));b.setAttribute('aria-pressed',String(i===j));nav.append(b)})
    scene.labels.forEach((v,j)=>{const b=button(v,()=>show(i,j));b.setAttribute('aria-pressed',String(k===j));stages.append(b)})
    stages.append(el('span',d.n+' illustrative responses','sample-size'))
    renderResults(d,body)
  }
  show(0,scenes[0].start)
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
if(mode==='preview'){await preview()} else {
await discover();await refresh()
let ticks=0
async function poll(){try{if(publicSite && (++ticks%6===0 || !endpoint))await discover();await refresh()}finally{setTimeout(poll,3500+Math.random()*1300)}}
setTimeout(poll,3500)

}
