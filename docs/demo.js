// Local practice room for the JetBlue common-rule vote.
export const roundId = 'jetblue-rule'
export const storageKey = 'macc7026.rehearsal.jetblue.v1'
const examples = [
  {name:'Maya', previous:'Defer disclosure', decision:'Support', reason:'I would wait if JetBlue had to disclose alone. A common rule makes its fuel data easier to compare with rivals.'},
  {name:'Leo', previous:'Separate sustainability report', decision:'Oppose', reason:'A common rule still costs money to verify. I would keep this metric in the sustainability report until its boundary is clearer.'},
  {name:'Anika', previous:'Form 10-K', decision:'Support', reason:'Fuel exposure affects the cash flow forecast. I want peers to disclose it on the same basis.'},
  {name:'Sam', previous:'Separate sustainability report', decision:'Support', reason:'I would support a common definition, even though I initially preferred a separate report.'}
]
const fresh = () => ({open:true, vote:null, display:{}})
function read() {
  const saved=localStorage.getItem(storageKey)
  if(saved){try{return JSON.parse(saved)}catch{/* An old demo may have been interrupted. */}}
  return fresh()
}
function summary(r,rows) {
  const decisions=r.fields.find(f=>f[0]==='decision').slice(3)
  const counts=decisions.map(v=>rows.filter(row=>row.decision===v).length)
  const channels=[...new Set(examples.map(row=>row.previous))].sort()
  const table=channels.map(channel=>[channel,...decisions.map(v=>rows.filter(row=>row.previous===channel&&row.decision===v).length)])
  const high=Math.max(...counts),tie=counts.every(v=>v===high)
  return {round:r.id,n:rows.length,case:{
    value:tie?String(rows.length):high+' / '+rows.length,
    finding:tie?'responses split evenly between support and opposition.':'chose “'+decisions[counts.indexOf(high)]+'”.',
    metrics:[],question:r.question,follow:r.follow,
    plot:{title:'Distribution of decisions',labels:decisions,series:[{label:'This round',values:counts}]},
    tables:[{title:'Voluntary choice and regulatory position',headers:['Original channel',...decisions],rows:table,
      note:examples.length+' sample students answered both questions. Your practice vote enters the overall tally.'}]}}
}
export function room(r,path,body) {
  const s=read(), rows=s.vote?[s.vote,...examples]:examples
  if(path==='mine')return {round:r.id,open:s.open,received:!!s.vote}
  if(path==='staff/view')return {round:r.id,open:s.open,rows:rows.map(row=>({...row,callId:examples.includes(row)?examples.indexOf(row):'practice'})),summary:summary(r,rows),display:s.display}
  if(path==='display')return s.display
  if(path==='submit'){
    if(!s.open)throw Error('Practice voting is closed. Reopen it on the example instructor dashboard.')
    if(!s.vote)s.vote={name:body.name,decision:body.values.decision,reason:body.values.reason}
  }else if(path==='staff/open'){s.open=true;s.display={}}
  else if(path==='staff/close')s.open=false
  else if(path==='staff/hide')s.display={}
  else if(path==='staff/release'){
    if(s.open)throw Error('Close practice voting before releasing results.')
    const quotes=body.quotes.filter(text=>rows.some(row=>row.reason===text)).slice(0,2)
    s.display={...summary(r,rows),quotes,quoteLabels:quotes.map(text=>{
      const labels=new Set(rows.filter(row=>row.reason===text).map(row=>row.decision))
      return labels.size===1?[...labels][0]:''
    })}
  }else throw Error('Unknown practice action.')
  localStorage.setItem(storageKey,JSON.stringify(s))
  return {ok:true}
}
