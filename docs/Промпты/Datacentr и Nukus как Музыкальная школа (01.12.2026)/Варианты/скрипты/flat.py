"""Расплющить DXF: все примитивы модели с вложенными блоками в мировых координатах, со слоем (слой 0 наследует слой вставки)."""
import logging; logging.disable(logging.WARNING)
import ezdxf, sys, collections, pickle
from ezdxf import path as zpath

def walk(entities, inherited=None, depth=0):
    for e in entities:
        lay = e.dxf.get('layer', '0')
        if lay == '0' and inherited: lay = inherited
        t = e.dxftype()
        if t == 'INSERT':
            if depth > 8: continue
            try:
                ve = list(e.virtual_entities())
            except Exception:
                continue
            yield from walk(ve, lay, depth+1)
        else:
            yield lay, e

def geom(e):
    """Список полилиний (списков (x,y)) и флаг заливки."""
    t = e.dxftype()
    try:
        if t == 'HATCH':
            out=[]
            for p in zpath.from_hatch(e):
                pts=[(v.x,v.y) for v in p.flattening(20)]
                if len(pts)>2: out.append(pts)
            return out, True
        if t in ('LINE','LWPOLYLINE','POLYLINE','ARC','CIRCLE','ELLIPSE','SPLINE','SOLID'):
            p = zpath.make_path(e)
            pts=[(v.x,v.y) for v in p.flattening(20)]
            if len(pts)>=2: return [pts], t=='SOLID'
    except Exception:
        pass
    return [], False

if __name__=='__main__':
    doc=ezdxf.readfile(sys.argv[1])
    out=collections.defaultdict(list)
    for lay,e in walk(doc.modelspace()):
        g,fill=geom(e)
        for pts in g:
            out[lay].append((e.dxftype(), fill, pts))
    pickle.dump(dict(out), open(sys.argv[2],'wb'))
    for l in sorted(out, key=lambda k:-len(out[k])):
        xs=[x for _,_,p in out[l] for x,y in p]; ys=[y for _,_,p in out[l] for x,y in p]
        ty=collections.Counter(t for t,_,_ in out[l])
        print(f"{l:40s} {len(out[l]):6d} {dict(ty)} x[{min(xs):.0f},{max(xs):.0f}] y[{min(ys):.0f},{max(ys):.0f}]")
