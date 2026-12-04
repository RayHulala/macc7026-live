"""Discussion statistics for completed responses. Public summaries contain only counts."""
from statistics import median

BALLOTS = [('Yes','Yes'),('Yes','No'),('No','Yes'),('No','No')]

def ballot(row):
    return BALLOTS.index((row['a'],row['b']))

def paired(rows, earlier):
    previous = {row['student']:row for row in earlier}
    return [(previous[row['student']],row) for row in rows if row['student'] in previous]

def summarize(rid, rows, earlier, versions):
    if rid.startswith('blackrock') and rid != 'blackrock-letter':
        matrix = [[0]*4 for _ in BALLOTS]
        for before, after in paired(rows, earlier):
            matrix[ballot(before)][ballot(after)] += 1
        return {'transitions':matrix}
    if rid == 'game-two':
        groups = [[0,0] for _ in range(4)]
        for row in rows:
            version = versions.get(row['student'])
            if version in (1,2):
                group = (0 if row['info']=='Reveal payoffs' else 2) + version - 1
                groups[group][0 if row['own']=='$60' else 1] += 1
        return {'byVersion':groups}
    if rid.startswith('bid-'):
        opening = [round(row['bid']*100) for row in earlier]
        current = [round(row['bid']*100) for row in rows]
        deltas = [round(b['bid']*100)-round(a['bid']*100) for a,b in paired(rows,earlier)]
        return {'openingMedian':median(opening) if opening else None,
                'currentMedian':median(current) if current else None,
                'changeMedian':median(deltas) if deltas else None,
                'changes':[sum(d>0 for d in deltas),sum(d==0 for d in deltas),sum(d<0 for d in deltas)]}
    return {}

def staff_context(rid, rows, earlier):
    for old,new in paired(rows,earlier):
        if rid=='blackrock-return':
            new['priorBallot']=ballot(old)
        elif rid=='bid-two':
            new['priorBid']=old['bid']
            diff=round(new['bid']*100)-round(old['bid']*100)
            new['movement']='Raised' if diff>0 else 'Lowered' if diff<0 else 'Unchanged'

def quote_labels(rid, rows, earlier, quotes):
    """Attribute the released excerpt to a decision only when its context is unambiguous."""
    old = {x['student']:x for x in earlier}
    labels = []
    for text in quotes:
        matches = set()
        for row in rows:
            if rid == 'blackrock-letter':
                for field,label in [('promiseA','Promise to index clients'),('promiseB','Promise to climate clients')]:
                    if row.get(field)==text: matches.add(label)
            elif row.get('reason')==text:
                if rid.startswith('blackrock'):
                    matches.add(['Backed both funds','Backed the index fund only','Backed the climate fund only','Opposed both votes'][ballot(row)])
                elif rid.startswith('bid-'):
                    previous = old.get(row['student'])
                    label = f"Bid ${row['bid']:.2f}"
                    if previous: label = f"${previous['bid']:.2f} → ${row['bid']:.2f}"
                    matches.add(label)
        labels.append(next(iter(matches)) if len(matches)==1 else '')
    return labels
