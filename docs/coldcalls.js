// The instructor's browser matches actual submissions. Only counts, in rubric order,
// are accepted by the optional follow-up service.
function matches([field,op,value],row) {
  const actual=row[field]
  if(actual==null)return false
  if(op==='is')return actual===value
  if(op==='gt')return actual>value
  if(op==='lt')return actual<value
  return new RegExp(value,'i').test(String(actual))
}
function evidence(row,rule,fields) {
  const textRule=rule?.when.find(([,op])=>op==='mentions')
  if(textRule){
    const text=String(row[textRule[0]])
    const match=text.match(new RegExp(textRule[2],'i'))
    const start=Math.max(0,match.index-75),end=Math.min(text.length,start+210)
    return (start?'…':'')+text.slice(start,end)+(end<text.length?'…':'')
  }
  const field=fields.find(key=>row[key])
  if(!field)return ''
  const text=String(row[field])
  return text.slice(0,210)+(text.length>210?'…':'')
}
function position(row,r){
  if(row.a)return (row.movement?row.movement+' · ':'')+'A '+row.a+' / B '+row.b
  if(row.bid!==undefined)return (row.priorBid!==undefined?'$'+row.priorBid.toFixed(2)+' → ':'')+'$'+row.bid.toFixed(2)
  if(row.info)return row.info+' · '+row.own
  if(row.allocation)return row.allocation
  if(!r.primary)return 'Client promises'
  return (row.previous?row.previous+' → ':'')+row[r.primary]+(r.id==='apple-bond'?' bp':r.id==='apple-rating'?' / 5':'')
}
export function classify(r,rubric,rows){
  const counts=rubric.rules.map(()=>0)
  const candidates=rows.map((row,index)=>{
    const hits=[]
    rubric.rules.forEach((rule,i)=>{
      if(rule.when.every(condition=>matches(condition,row))){hits.push(i);counts[i]++}
    })
    const topic=hits.length?hits[0]:-1,rule=rubric.rules[topic]
    return {key:row.callId??index,name:row.name,topic,hits,label:rule?.label||'Clarify the reasoning',
      question:rule?.question||rubric.fallback,quote:evidence(row,rule,rubric.fields),position:position(row,r),
      vote:row.a?row.a+'/'+row.b:row.decision, rating:row.rating}
  })
  return {counts,candidates}
}
export function selectPair(rid,candidates,previous=[],excluded=new Set()){
  const pool=candidates.filter(c=>!excluded.has(c.key))
  const previousCards=previous.map(key=>pool.find(c=>c.key===key)).filter(Boolean)
  if(previousCards.length===2&&previousCards.every(c=>c.topic>=0)&&previousCards[0].topic!==previousCards[1].topic)return previousCards
  // Prefer a previous anchor when it has equal teaching value.
  const weight=c=>(c.topic<0?0:100-Math.min(c.topic,20))+(previous.includes(c.key) ? 0.05 : 0)
  const ranked=pool.slice().sort((a,b)=>weight(b)-weight(a))
  const first=ranked[0]
  if(!first)return []
  function contrast(c){
    let score=weight(c)
    if(c.topic>=0&&c.topic!==first.topic)score+=120
    if(rid==='blackrock-open'&&first.vote===c.vote&&c.topic!==first.topic)score+=30
    if(rid==='apple-bond'&&first.rating!=null&&c.rating!=null&&c.topic!==first.topic)score+=15-Math.abs(c.rating-first.rating)*3
    return score
  }
  const next=ranked.slice(1).sort((a,b)=>contrast(b)-contrast(a))[0]
  return next?[first,next]:[first]
}

function node(tag,value,cls){
  const n=document.createElement(tag)
  if(value!=null)n.textContent=value
  if(cls)n.className=cls
  return n
}
export function makePanel(rubrics,api,isDemo){
  let round='',pair=[],excluded=new Set(),lastSend=0,pending=false
  let summary=null,lastState=null,box=null,notice=''
  function draw(){
    if(!box||!lastState)return
    box.replaceChildren()
    const heading=node('div',null,'call-head')
    heading.append(node('h2','Who to call on'))
    const cards=selectPair(round,summary.candidates,pair,excluded)
    pair=cards.map(c=>c.key)
    if(summary.candidates.length>2){
      const next=node('button','Other answers','secondary');next.type='button'
      next.onclick=()=>{
        pair.forEach(key=>excluded.add(key))
        if(excluded.size>=summary.candidates.length)excluded.clear()
        pair=[];draw()
      };heading.append(next)
    }
    box.append(heading)
    if(summary.candidates.length){
      const themes=rubrics[round].rules.map((rule,i)=>({label:rule.label,count:summary.counts[i]}))
        .filter(t=>t.count).sort((a,b)=>b.count-a.count)
      const unmatched=summary.candidates.filter(c=>!c.hits.length).length
      const items=themes.slice(0,3).map(t=>t.label+' ('+t.count+')')
      if(unmatched)items.push('Open reasoning ('+unmatched+')')
      const counts=node('p',items.join('  ·  '),'call-position')
      counts.title='Most frequent teaching themes. An answer may match more than one.'
      box.append(counts)
    }
    const grid=node('div',null,'call-grid')
    for(const [i,c] of cards.entries()){
      const card=node('article',null,'call-card')
      card.append(node('small',(i?'Then ask':'Ask first')+' · '+c.label),node('h3',c.name),node('p',c.position,'call-position'))
      if(c.quote)card.append(node('blockquote','“'+c.quote+'”'))
      card.append(node('p',c.question,'call-question'));grid.append(card)
    }
    if(!cards.length)grid.append(node('p','Suggestions will appear with the first response.'))
    box.append(grid)
    const ai=lastState.ai||{}, foot=node('div',null,'call-ai')
    if(ai.question){
      const targets=ai.topics.map(id=>cards.find(c=>c.hits.includes(id))||summary.candidates.find(c=>c.hits.includes(id))).filter(Boolean)
      const names=[...new Set(targets.map(c=>c.name))]
      foot.append(node('small','SiliconFlow follow-up'+(names.length?' · '+names.join(' and '):'')),node('p',ai.question,'call-question'))
    }
    if(isDemo){foot.append(node('small','Practice room · suggestions use the teaching notes.'));box.append(foot);return}
    if(ai.available){
      const btn=node('button',ai.enabled?'Pause AI follow-ups':'Start AI follow-ups','secondary')
      btn.type='button';btn.disabled=pending
      btn.onclick=()=>send(ai.enabled?'pause':'start')
      foot.append(btn)
      if(ai.error){
        const retry=node('button','Retry','secondary');retry.type='button';retry.disabled=pending
        retry.onclick=()=>send('retry');foot.append(retry)
      }
      let info=ai.error|| (ai.pending?'Preparing a follow-up…':ai.enabled?(summary.counts.some(Boolean)?'AI follow-ups on.':'Waiting for the first matching teaching theme.'):'Sends aggregate teaching themes to SiliconFlow.')
      if(ai.seconds!=null&&!ai.pending&&!ai.error)info+=' Last reply '+ai.seconds+' s.'
      foot.append(node('small',notice||info))
    }else foot.append(node('small',!lastState.ai?'Start the updated Mac kit to enable SiliconFlow.':'Optional AI follow-ups · run Configure-SiliconFlow.command on the teaching Mac.'))
    box.append(foot)
  }
  async function send(op){
    if(pending||!lastState||isDemo)return
    pending=true;notice='';lastSend=Date.now();const requested=round
    try{
      const result=await api('staff/coach',{round,op,counts:summary.counts})
      if(requested===round)lastState={...lastState,ai:result}
    }catch{if(requested===round)notice='Could not update AI follow-ups. Local questions are ready.'}
    finally{pending=false;if(requested===round)draw()}
  }
  function update(s,r){
    if(round!==s.round){
      round=s.round;pair=[];excluded=new Set();lastSend=0;notice='';box=null
    }
    lastState=s
    if(!r||!rubrics[r.id]){summary=null;return}
    summary=classify(r,rubrics[r.id],s.rows)
    const ai=s.ai||{}
    if(ai.enabled&&!ai.pending&&!ai.error&&summary.counts.some(Boolean)&&Date.now()-lastSend>2500){
      const signature=summary.counts.map(n=>n<3?n:3+Math.floor(Math.log2(n/3))).join(',')
      if(signature!==ai.signature)void send('update')
    }
  }
  return {update,mount(parent){if(!summary)return;box=node('section',null,'call-panel');parent.append(box);draw()}}
}
