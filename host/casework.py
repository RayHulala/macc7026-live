"""Validation, matching and teaching comparisons for the later case sessions."""
from collections import Counter, defaultdict
from decimal import Decimal, InvalidOperation
from statistics import median
import re

EARLIER = {'ferrari-board':'ferrari-open','calyx-final':'calyx-open','jetblue-rule':'jetblue-board',
           'mlf-vote':'mlf-rank','apple-bond':'apple-rating','hkex-clause':'hkex-comment'}
ROLES = ['Consumer','Employee','Shareholder','Supplier','Animal rights activist']

def field_value(field,value):
    key,label,kind,*limits=field
    if kind=='group':
        if isinstance(value,str) and re.fullmatch('[A-Za-z]',value.strip()): return value.strip().upper()
    elif kind=='short':
        if isinstance(value,str) and 0<len(value.strip())<=120:return value.strip()
    elif kind=='select':
        if isinstance(value,str) and value in limits:return value
    elif kind in ('decimal','optionalScore'):
        if kind=='optionalScore' and value in (None,''):return None
        if isinstance(value,str) and len(value)<=20:
            try:
                x=Decimal(value)
                lo,hi,step=map(lambda v:Decimal(str(v)),limits)
                if x.is_finite() and lo<=x<=hi and x%step==0:return float(x)
            except InvalidOperation:pass
    raise ValueError('Check the entry for '+label+'.')

def finalize(c,rid,student,row):
    if rid in ('mlf-rank','mlf-vote'):
        manager=rid=='mlf-rank'
        slot='Manager' if manager else row['role']
        if manager and len({row['rank'+str(i)] for i in range(1,6)})!=5:
            raise ValueError('Rank each stakeholder exactly once.')
        if c.execute('SELECT 1 FROM role_ballot WHERE round=? AND team=? AND role=?',(rid,row['team'],slot)).fetchone():
            raise ValueError('This group and role already submitted. Ask the teaching team to check the recorded ballot.')
        other='mlf-vote' if manager else 'mlf-rank'
        if c.execute('SELECT 1 FROM response WHERE round=? AND student=?',(other,student)).fetchone():
            raise ValueError('The manager and stakeholder ballots require different participants.')
        c.execute('INSERT INTO role_ballot VALUES(?,?,?)',(rid,row['team'],slot))
    elif rid=='apple-rating':
        row['score']=round((int(row['facility'])*row['weight']+int(row['supply'])*(100-row['weight']))/100,2)
    elif rid=='apple-bond':
        row['spread']=round(100*(row['conventional']-row['green']),1)

def contextualize(rid,rows,earlier):
    prev={r['student']:r for r in earlier}
    for r in rows:
        old=prev.get(r['student'])
        if rid=='apple-bond':
            r['rating']=old['score'] if old else r.get('reportedScore')
            r['ratingSource']='Same browser' if old else ('Student entry' if r['rating'] is not None else 'Unavailable')
        elif old and rid in ('jetblue-rule','ferrari-board','calyx-final'):
            r['previous']=old['decision']
            if rid!='jetblue-rule':r['movement']='Held' if old['decision']==r['decision'] else 'Switched'

def med(nums,places=2):
    return round(median(nums),places) if nums else '—'

def tab(title,headers,rows,note=''):
    return dict(title=title,headers=headers,rows=rows,note=note)

def summarize(r,rows,earlier):
    rid=r['id']; n=len(rows); prev={x['student']:x for x in earlier}
    primary=r['primary']; counts=Counter(x[primary] for x in rows)
    opts=next((f[3:] for f in r['fields'] if f[0]==primary),[])
    def bars(title,labels,series):
        return dict(title=title,labels=labels,series=[dict(label=name,values=[ct[k] for k in labels]) for name,ct in series])
    result=dict(question=r['question'],follow=r['follow'],metrics=[],plot=None,tables=[])
    if opts:result['plot']=bars('Distribution of decisions',opts,[('This round',counts)])
    leaders=[k for k,c in counts.items() if c==max(counts.values())] if n else []
    result['value']=str(counts[leaders[0]])+' / '+str(n) if len(leaders)==1 else str(n)
    result['finding']='chose “'+str(leaders[0])+'”.' if len(leaders)==1 else 'responses, with a tie for the most common position.'
    def table(*args):result['tables'].append(tab(*args))
    if rid in ('ferrari-open','ferrari-board','calyx-open','calyx-final'):
        if rid in EARLIER:
            opening=Counter(x['decision'] for x in earlier)
            result['plot']=bars('Opening and final recommendations',opts,[('Opening',opening),('Final',counts)])
            pairs=Counter((prev[x['student']]['decision'],x['decision']) for x in rows if x['student'] in prev)
            match=sum(pairs.values());switched=sum(v for (a,b),v in pairs.items() if a!=b)
            result['metrics']=[[switched,'Switched'],[match,'Matched across rounds']]
            table('Where opinions moved',['Opening / final']+opts,[[a]+[pairs[a,b] for b in opts] for a in opts],'Only students who responded in both rounds.')
        elif rid=='ferrari-open':
            table('What each proposal changes',['Priority','Decision variable'],[['Factory upgrades','Operating costs and direct emissions'],['Supplier materials','Input costs and value-chain emissions'],['Vehicle electrification','Product margins and customer demand']])
        else:
            table('Two decisions for the buyer',['Consider','Question'],[['Coverage','Would developer fees bring more projects into view?'],['Credibility','Could an unfavourable rating disappear?']])
    elif rid=='rebate-policy':
        result['metrics']=[[med([x['shareA'] for x in rows]),'Median income burden · A (%)'],
                           [med([x['shareB'] for x in rows]),'Median income burden · B (%)']]
        table('Who bears a net cost?',['Submitted household outcome','Rule A','Rule B'],
              [[label]+[sum(fn(x['cost'+k]) for x in rows) for k in 'AB'] for label,fn in [('Pays after rebate',lambda v:v>0),('Breaks even',lambda v:v==0),('Receives a net benefit',lambda v:v<0)]],
              'Counts are student calculations. More than one student can represent the same household.')
    elif rid=='mlf-demand':
        result['value']=str(len(counts));result['finding']='stakeholder roles contributed demands.'
        result['metrics']=[[n,'Individual demands']]
        table('Prepare the negotiation',['Ask the spokesperson','Discuss'],[['Action','What should the manager commit to?'],['Concession','What could your role give up?']])
    elif rid=='mlf-rank':
        result['plot']=bars('First priority across mixed groups',ROLES,[('Manager rankings',counts)])
        table('Where each demand finished',['Role','First','Last','Mean rank'],[[role,counts[role],sum(x['rank5']==role for x in rows),round(sum(i for x in rows for i in range(1,6) if x['rank'+str(i)]==role)/n,2) if n else '—'] for role in ROLES])
    elif rid=='mlf-vote':
        ranks={x['team']:x for x in earlier}
        teams=sorted(set(ranks)|{x['team'] for x in rows})
        support=Counter(x['team'] for x in rows if x['decision']=='Retain')
        cast=Counter(x['team'] for x in rows)
        first=[x for x in rows if x['team'] in ranks and ranks[x['team']]['rank1']==x['role']]
        others=[x for x in rows if x['team'] in ranks and ranks[x['team']]['rank1']!=x['role']]
        def fraction(cohort):
            return str(sum(x['decision']=='Retain' for x in cohort))+' / '+str(len(cohort)) if cohort else '—'
        result['value']=fraction(first)
        result['finding']='first-ranked stakeholders voted to retain their manager.'
        result['metrics']=[[fraction(others),'Other roles voting to retain'],[str(sum(cast[t]==5 for t in teams))+' / '+str(len(teams)),'Groups with all 5 ballots']]
        table('Negotiated outcome by group',['Group','Top priority','Retain','Replace','Missing'],[[t,ranks[t]['rank1'] if t in ranks else 'Pending',support[t],cast[t]-support[t],5-cast[t]] for t in teams],'Each represented role has one ballot. Read partial groups separately.')
    elif rid=='jetblue-board':
        by_metric=defaultdict(Counter)
        families=[('Renewable or alternative fuel',['renewable','alternative fuel','sustainable aviation fuel']),
                  ('Fuel or energy use',['fuel','energy']),('Emissions',['emission','co2','carbon dioxide']),
                  ('Labour and safety',['labor','labour','employee','safety','accident','fatalit'])]
        for x in rows:
            label=x['metric'].casefold()
            family=next((name for name,terms in families if any(t in label for t in terms)),'Other measures')
            by_metric[family][x['decision']]+=1
        table('Do similar measures go to different places?',['Metric family','10-K','Separate','Defer'],
              [[k]+[v[o] for o in opts] for k,v in sorted(by_metric.items())],
              'Grouped by keywords in the metric students named. The instructor can see the exact wording.')
    elif rid=='jetblue-rule':
        pairs=Counter((prev[x['student']]['decision'],x['decision']) for x in rows if x['student'] in prev)
        table('Voluntary choice and regulatory position',['Original channel','Support','Oppose'],[[k,pairs[k,'Support'],pairs[k,'Oppose']] for k in ('Form 10-K','Separate sustainability report','Defer disclosure')],f'{sum(pairs.values())} students answered both questions.')
    elif rid=='hkex-comment':
        table('Who wants which rule?',['Perspective']+opts,[[k]+[sum(x['role']==k and x['decision']==v for x in rows) for v in opts] for k in ('Issuer','Investor')])
    elif rid=='hkex-clause':
        result['plot']=bars('Comments and proposed provisions',opts,[('Initial comments',Counter(x['decision'] for x in earlier)),('Draft provisions',counts)])
        table('Test the wording',['Question','What to look for'],[['Measurement','Could two issuers apply the definition consistently?'],['Relief','Who can use the relief and when does it end?']])
    elif rid=='apple-rating':
        scores=[x['score'] for x in rows]; equal=[(int(x['facility'])+int(x['supply']))/2 for x in rows]
        labels=['1 to <2','2 to <3','3 to <4','4 to 5']
        def bins(vals):return Counter(labels[min(int(v)-1,3)] for v in vals)
        result['value']=str(med(scores));result['finding']='was the median weighted climate score, out of five.'
        result['metrics']=[[med(equal),'Median at equal weights'],[n,'Analysts']]
        result['plot']=bars('Recalculate the same assessments at 50/50',labels,[('Own weights',bins(scores)),('Equal weights',bins(equal))])
        table('Where did analysts differ?',['Component','Median score / 5','Median weight'],[[name,med([int(x[key]) for x in rows]),(str(med([fn(x['weight']) for x in rows]))+'%') if n else '—'] for name,key,fn in [('Own facilities','facility',lambda w:w),('Manufacturing','supply',lambda w:100-w)]])
    elif rid=='apple-bond':
        contextualize(rid,rows,earlier)
        spreads=[x['spread'] for x in rows];split={'Accept less yield':sum(v>0 for v in spreads),'Same yield':spreads.count(0),'Require more yield':sum(v<0 for v in spreads)}
        result['value']=str(med(spreads,1))+' bp';result['finding']='median yield concession relative to each bidder’s conventional benchmark.'
        result['metrics']=[[med([x['green'] for x in rows],3),'Median green bid (%)'],[sum(x['ratingSource']=='Same browser' for x in rows),'Linked January 12 scores']]
        result['plot']=bars('How investors priced the green issue',list(split),[('Individual bids',Counter(split))])
        bands=[('1 to <3',1,3),('3 to <4',3,4),('4 to 5',4,6)]
        groups=[[x['spread'] for x in rows if x['rating'] is not None and lo<=x['rating']<hi] for _,lo,hi in bands]
        table('Does a higher issuer score go with a bigger concession?',['January 12 score','Bidders','Median spread (bp)'],[[label,len(g),med(g,1)] for (label,_,_),g in zip(bands,groups)],f"{sum(x['ratingSource']=='Student entry' for x in rows)} manually supplied scores included. Bidders without a score enter the overall results only.")
    return result
