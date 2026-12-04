const ballots=['Both funds','Index only','Climate only','Neither fund']
const short=['Both','Index','Climate','Neither']
const yesNo=['Yes / Yes','Yes / No','No / Yes','No / No']
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const pct=(n,d)=>d?Math.round(100*n/d)+'%':'—'
const money=c=>c==null?'—':'$'+(c/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:3})
function e(tag,txt,cls){const node=document.createElement(tag);if(txt!=null)node.textContent=txt;if(cls)node.className=cls;return node}
function card(head,sub){const a=e('section',null,'evidence');a.append(e('h3',head),e('p',sub,'caption'));return a}
function metric(n,label){const box=e('div',null,'metric');box.append(e('b',n),e('span',label));return box}
function chart(panel,labels,series){
  const legend=e('div',null,'legend')
  for(const [i,s] of series.entries()){const l=e('span',s.label+' · '+sum(s.values),'legend-item shade'+i);legend.append(l)}
  panel.append(legend)
  const maxBase=100
  labels.forEach((label,k)=>{
    const row=e('div',null,'plot-row');row.append(e('strong',label))
    const bands=e('div',null,'bands')
    series.forEach((s,i)=>{
      const n=s.values[k],total=sum(s.values),band=e('div',null,'band'),line=e('div',null,'band-line'),ink=e('i',null,'ink shade'+i)
      ink.style.width=(total?100*n/total:0)/maxBase*100+'%'
      line.append(ink);band.append(line,e('span',pct(n,total)));band.title=s.label+': '+n+' of '+total;bands.append(band)
    });row.append(bands);panel.append(row)
  })
}
function heatmap(panel,matrix,onGroup){
  const t=e('table',null,'heatmap');t.setAttribute('aria-label','Opening vote rows and return vote columns. Select a cell for its count.')
  const h=t.createTHead().insertRow();h.append(e('th','Open ↓ / Return →'))
  short.forEach(x=>h.append(e('th',x)))
  const body=t.createTBody(),details=e('p',null,'cell-detail')
  const max=Math.max(1,...matrix.flat())
  const cells=[]
  function choose(i,j,filter=false){
    cells.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.p===i+','+j)))
    const n=matrix[i][j],row=sum(matrix[i])
    details.textContent=n+' of '+row+' whose opening vote was “'+ballots[i]+'” chose “'+ballots[j]+'” on the return vote'+(row?' ('+pct(n,row)+').':'.')
    if(filter && onGroup)onGroup(i,j)
  }
  let pick=[0,0],best=-1
  matrix.forEach((values,i)=>{
    const r=body.insertRow();r.append(e('th',short[i]))
    values.forEach((n,j)=>{
      if(i!==j && n>best){best=n;pick=[i,j]}
      const b=e('button',String(n),'matrix-cell');b.type='button';b.dataset.p=i+','+j
      b.setAttribute('aria-label',ballots[i]+' to '+ballots[j]+', '+n+' students')
      const w=n/max;b.style.background=n?'hsl(164 34% '+(92-w*65)+'%)':'#f4f2ed';b.style.color=w>.64?'white':'#1c3833'
      b.onclick=()=>choose(i,j,true);cells.push(b);r.insertCell().append(b)
    })
  })
  if(best<=0){const flat=matrix.flat();const index=flat.indexOf(Math.max(...flat));pick=[Math.floor(index/4),index%4]}
  panel.append(t,details);choose(...pick)
}
function statement(parent,value,words,metrics){
  const a=e('div',null,'finding');const h=e('h2')
  if(value)h.append(e('em',value),document.createTextNode(' '))
  h.append(document.createTextNode(words));const m=e('aside',null,'metrics');m.append(...metrics);a.append(h,m);parent.append(a)
}
function quoteSection(parent,quotes,labels=[]){
  if(!quotes?.length)return
  const area=e('section',null,'voices');area.append(e('h3','Student reasoning'))
  const grid=e('div',null,'voice-grid')
  quotes.forEach((q,i)=>{const box=e('div');if(labels[i])box.append(e('h4',labels[i],'quote-label'));box.append(e('blockquote','“'+q+'”'));grid.append(box)})
  area.append(grid);parent.append(area)
}
function discussion(parent,q,follow){
  const a=e('section',null,'discuss')
  a.append(e('span','Discuss','discuss-label'),e('h3',q),e('p',follow))
  const toggle=e('button','Focus discussion','focus-toggle');toggle.type='button'
  toggle.onclick=()=>{const focused=parent.classList.toggle('focused');toggle.textContent=focused?'Show class evidence':'Focus discussion';toggle.setAttribute('aria-pressed',String(focused));parent.scrollIntoView({block:'start'})}
  a.append(toggle);parent.append(a)
}
function changeList(panel,labels,values){
  const total=sum(values)
  labels.forEach((v,i)=>{
    const row=e('div',null,'change-row');row.append(e('strong',v),e('b',String(values[i])),e('span',pct(values[i],total)));panel.append(row)
  })
}
function blackrock(d,parent,onGroup){
  const series=d.charts.map((s,i)=>({label:i?'Return':'Opening',values:yesNo.map(k=>s.counts[k]??0)}))
  const v=series[series.length-1].values,n=sum(v),isReturn=series.length===2
  const matrix=d.outcomes?.transitions
  const matched=matrix?sum(matrix.flat()):0, held=matrix?sum(matrix.map((r,i)=>r[i])):0
  const stats=[metric(pct(v[0]+v[1],n),'Support · index'),metric(pct(v[0]+v[2],n),'Support · climate')]
  if(isReturn && matrix)stats.push(metric((matched-held)+' / '+matched,'Changed a vote'))
  const leaders=v.map((count,i)=>count===Math.max(...v)?i:-1).filter(i=>i>=0)
  const leading=['backed the upgrade for both funds.','backed the upgrade only for the index fund.','backed the upgrade only for the climate fund.','opposed the upgrade for both funds.']
  if(isReturn && sum(series[0].values) && leaders.length===1 && leaders[0]===2){
    const old=pct(series[0].values[2],sum(series[0].values)), now=pct(v[2],n)
    statement(parent,old===now?now:old+' → '+now,'backed the upgrade only for the climate fund.',stats)
  }else if(leaders.length===1)statement(parent,pct(v[leaders[0]],n),leading[leaders[0]],stats)
  else statement(parent,'','The most common voting positions tied.',stats)
  const panels=e('div',null,'evidence-grid')
  const a=card('How the class voted','Each student casts one vote for each fund on the same furnace upgrade.')
  chart(a,ballots,series);panels.append(a)
  if(isReturn && matrix){
    const b=card('Who changed position?',matched+' students answered both rounds. Select a cell to trace their votes.')
    heatmap(b,matrix,onGroup);panels.append(b)
  }else{
    const b=card('What the clients authorised','Both funds hold the same shares.')
    b.append(e('h4','Conventional index fund'),e('p','Clients chose broad market exposure and a financial return objective.'),
       e('h4','Climate-mandated fund'),e('p','Clients authorised votes to reduce emissions, even at some financial cost.'));panels.append(b)
  }
  parent.append(panels)
  discussion(parent,'If the furnace cuts emissions but lowers expected returns, which fund still has authority to vote yes?',
    'For the index fund, which cash flow would justify the upgrade? For the climate fund, how much return did clients authorise you to give up?')
}
function games(d,parent){
  const n=d.n
  if(d.round==='game-one'){
    const equal=d.charts[0].counts['$50 each']||0
    statement(parent,pct(equal,n),'chose an equal split.',[metric(String(equal)+' / '+n,'Chose $50 each'),metric('$10','Cost of equalising'),metric('$40','Gain to recipient')])
    const a=card('The allocation decision','Share of completed responses');chart(a,['$60 for me / $10 for them','$50 for each player'],[{label:'Game I',values:[n-equal,equal]}]);parent.append(a)
    discussion(parent,'What did the student who chose equality buy with the $10 they gave up?','Both equality and the total payoff change. Which motive can this choice distinguish?');return
  }
  const values=d.outcomes?.byVersion
  const hidden=d.charts[0].counts['Keep hidden']||0
  statement(parent,pct(hidden,n),'chose to leave the other player’s payoffs hidden.',[metric(String(n-hidden),'Revealed payoffs'),metric(String(hidden),'Kept hidden'),metric(String(n),'Final choices')])
  const grid=e('div',null,'evidence-grid')
  const a=card('Who took $60?','Each percentage uses the students in its own information group.')
  if(values){
    const revealed=values.slice(0,2),kept=values.slice(2)
    const groups=[revealed,kept].map(group=>[sum(group.map(x=>x[0])),sum(group.map(x=>x[1]))])
    chart(a,['Took $60','Took $50'],groups.map((v,i)=>({label:i?'Kept hidden':'Revealed',values:v})))
    const b=card('What did taking $60 mean?','Cells show how many chose $60 out of those assigned that version.')
    const t=e('table',null,'data-table'),h=t.createTHead().insertRow()
    ;['Payoff to the other player','Revealed','Hidden'].forEach(x=>h.append(e('th',x)))
    const body=t.createTBody()
    for(let i=0;i<2;i++){const row=body.insertRow();row.append(e('th',i?'$50 if you take $60; $10 otherwise':'$10 if you take $60; $50 otherwise'))
      for(const g of [i,i+2])row.insertCell().textContent=values[g][0]+' / '+sum(values[g])}
    b.append(t);grid.append(a,b)
  }else{chart(a,['$60','$50'],[{label:'All choices',values:[d.charts[1].counts['$60'],d.charts[1].counts['$50']]}]);grid.append(a)}
  parent.append(grid)
  discussion(parent,'Why might someone prefer to choose before learning who bears the cost?','Compare the two payoff versions among those who looked. Students chose whether to look, so differences between information groups can also reflect who selected into each group.')
}
function bids(d,parent){
  const m=d.outcomes||{},second=d.round==='bid-two',counts=m.changes||[0,0,0],matched=sum(counts)
  if(second && matched){
    const v=m.changeMedian
    statement(parent,v===0?'0¢':(v>0?'+':'−')+Math.abs(v)+'¢','median change in an individual bid when the gift depended on buying.',[metric(money(m.openingMedian),'Median · first bid'),metric(money(m.currentMedian),'Median · second bid'),metric(String(matched),'Matched bidders')])
  }else{statement(parent,money(m.currentMedian),'median bid for a share paying $0.60 in cash.',[metric(String(d.n),'Bidders this round'),metric('$0.40','Gift to charity')])}
  const grid=e('div',null,'evidence-grid'),a=card('Distribution of bids','Both rounds use the same price bands and percentage scale.')
  const labels=Object.keys(d.charts[0].counts);chart(a,labels,d.charts.map(s=>({label:s.title,values:labels.map(k=>s.counts[k])})))
  grid.append(a)
  if(second && m.changes){
    const b=card('How individuals revised','Direction of change for the '+matched+' students who bid in both rounds.')
    changeList(b,['Raised their bid','Kept the same bid','Lowered their bid'],counts);grid.append(b)
  }else{const b=card('What changes in the comparison?','The investor receives the same cash dividend.')
    b.append(e('h4','First bid'),e('p','The charity receives the gift whoever buys the share.'),e('h4','Second bid'),e('p','The charity receives the gift only if you buy the share.'));grid.append(b)}
  parent.append(grid)
  discussion(parent,second?'The dividend stayed at $0.60. What could make the second bid different?':'Would you pay above $0.60 for a donation that happens anyway?',
    second?(counts[0] && counts[1]?'Compare a bidder who raised their price with one who held it fixed. Which explanation relies on changing the charity’s outcome?':'Which part of your bid comes from owning the share, and which part comes from causing the gift?'):'What would paying a premium tell us about owning the share? What would it tell us about the effect of buying it?')
}
export function renderResults(d,parent,onGroup){
  if(!d.round){parent.append(e('p','Waiting for results to be released.'));return}
  if(!d.n){parent.append(e('p','No submissions in this round yet.','panel'));return}
  const out=e('div',null,'results')
  if(d.case){
    const c=d.case
    statement(out,c.value,c.finding,c.metrics.map(([v,label])=>metric(v,label)))
    const grid=e('div',null,'evidence-grid')
    if(c.plot){const p=card(c.plot.title,'Share of responses within each series.');chart(p,c.plot.labels,c.plot.series);grid.append(p)}
    for(const section of c.tables){
      const p=card(section.title,section.note),wrap=e('div',null,'case-table-wrap'),t=e('table',null,'case-table')
      const head=t.createTHead().insertRow();for(const h of section.headers)head.append(e('th',h))
      const body=t.createTBody()
      for(const values of section.rows){const row=body.insertRow();values.forEach((v,i)=>{if(i===0){const th=e('th',v);th.scope='row';row.append(th)}else row.insertCell().textContent=v})}
      wrap.append(t);p.append(wrap);grid.append(p)
    }
    out.append(grid);discussion(out,c.question,c.follow)
  }else if(d.round==='blackrock-letter'){
    statement(out,String(d.n),'students drafted a promise to each fund’s clients.',[])
    discussion(out,'Which sentence makes a promise the fund can actually keep?','Compare the decision the fund controls, the cost clients have authorised, and the evidence a client could check.')
  }else if(d.round.startsWith('blackrock')) blackrock(d,out,onGroup)
  else if(d.round.startsWith('game')) games(d,out)
  else bids(d,out)
  quoteSection(out,d.quotes,d.quoteLabels)
  parent.append(out)
}
