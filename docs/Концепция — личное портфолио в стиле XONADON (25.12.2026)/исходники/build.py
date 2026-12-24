from PIL import Image
import numpy as np,re,json,os
from scipy import ndimage as nd
S='C:/Claude/portfolio/site/public/'
def lut(stops):
  xs=[s[0] for s in stops];c=[[int(s[1][i:i+2],16) for i in(1,3,5)] for s in stops]
  return np.stack([np.interp(np.arange(256),xs,[k[j] for k in c]) for j in range(3)],1)
def lum(a):return (a[...,:3]@np.array([.299,.587,.114])).clip(0,255).astype(int)
PL={'nurafshon':(0x3a,0x2e,0x30),'datacentr':(0x1b,0x2a,0x3b),'nukus':(0x43,0x2b,0x38)}
for n in PL:
  a=np.array(Image.open(f'img/mod-{n}.png').convert('RGBA')).astype(float);L=lum(a)
  # цвет плиты — самый частый непрозрачный
  op=a[...,3]>250;q=(a[...,:3][op]).astype(int);k=np.bincount(q[:,0]*65536+q[:,1]*256+q[:,2]).argmax();pc=np.array([k>>16,k>>8&255,k&255],float)
  t=(a[...,:3]@pc)/(pc@pc);res=np.abs(a[...,:3]-t[...,None]*pc).max(-1)
  m=op&(res<5)&(t>.3)&(t<1.06);lab,c=nd.label(m);sz=nd.sum(m,lab,range(1,c+1))
  keep=np.isin(lab,[i+1 for i,s in enumerate(sz) if s>2500 and (nd.sum(np.ones_like(m)*(t>.97)*(lab==i+1))>0 or True)]) if n!='nukus' else lab==(1+int(np.argmax(sz)))
  if n!='nurafshon':keep=lab==(1+int(np.argmax(sz)))
  o=lut([(0,'#1e1916'),(70,'#4a413a'),(140,'#a08f7b'),(200,'#dccfbd'),(255,'#fffaf2')])[L]
  tt=np.clip(t,0,1)[...,None];pl=np.array([0xc9,0x9d,0x6a])*(.42+.58*tt)
  o[keep]=pl[keep];ed=nd.binary_dilation(keep,iterations=4)&~keep&(a[...,3]>0);lp=pc@np.array([.299,.587,.114]);q=np.clip((L-lp)/(235-lp),0,1)[...,None];o[ed&(L>=lp-6)]=(np.array([0xc9,0x9d,0x6a])*(1-q)+np.array([0xff,0xfa,0xf2])*q)[ed&(L>=lp-6)];r=np.dstack([o,a[...,3]]).clip(0,255).astype('uint8');im=Image.fromarray(r);im.crop(im.getbbox()).save(f'img/m-{n}.png')
  # план из иконки
  ic=np.array(Image.open(S+f'icons/{n}-head-2.png').convert('RGB')).astype(float)[260:1090,60:1130]
  l=lum(ic).astype(float);bg=np.median(l);al=((l-bg-10)/(l.max()-bg-20)).clip(0,1)*255
  p=np.zeros(al.shape+(4,),'uint8');p[...,:3]=(74,65,58);p[...,3]=al;i=Image.fromarray(p);i.crop(i.getbbox()).save(f'img/p-{n}.png')
  cv=np.array(Image.open(S+f'projects/{n}/'+('cover.jpg' if n=='nurafshon' else 'cover-2.jpg')).convert('RGB').resize((1800,1273),Image.LANCZOS)).astype(float)
  Image.fromarray(lut([(0,'#1e1916'),(40,'#2b2420'),(100,'#6b5a4a'),(155,'#cda677'),(255,'#f6e9d6')])[lum(cv)].astype('uint8')).save(f'img/c-{n}.jpg',quality=92)
  for j in range(1,5):
    s=Image.open(S+f'projects/{n}/sheets/{j:02d}.jpg');s.thumbnail((1200,1200));s.convert('RGB').save(f'img/s-{n}-{j}.jpg',quality=88)
pt=Image.open(S+'icons/telegram-plane-tight.png').convert('RGBA');A=pt.split()[3];Image.merge('RGBA',[Image.new('L',pt.size,v) for v in(74,65,58)]+[A]).save('img/tg.png')
h=open(S+'c/nurafshon-walk00/index.html',encoding='utf8').read()
wd,wt,ld,lt,f=re.findall(r'class="xh-lm-[dts]" d="([^"]*)"',h)[:5]
def mark(w):return f'<svg style="width:{w}px;flex:none" viewBox="0 0 380.8 440"><path fill="#4a413a" d="{wd}"/><path fill="#8f8373" d="{wt}"/><path fill="#c99d6a" d="{f}"/></svg>'
AR='<svg class="ar" viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg>';AL='<svg class="ar" viewBox="0 0 24 24"><path d="M20 12H5M11 6l-6 6 6 6"/></svg>'
def cross(s):
  T={}
  for i,c in enumerate('ARCHITECTURE'):T[(i,7)]=(c,'t')
  for i,c in enumerate('PORTFOLIO'):T[(4,i)]=(c,'d')
  for i,c in enumerate('UMID'):T[(9,7+i)]=(c,'o')
  for r,c in((3,'2'),(5,'2'),(6,'6')):T[(r,1)]=(c,'l')
  C={'t':('#a4988a','#7d7265','#8f8373','#fffaf2'),'d':('#5a4f46','#2f2823','#4a413a','#f6f1ea'),'o':('#d9b080','#a67b4a','#c0935f','#2b2420'),'l':('#e9dfd0','#bdae99','#d4c8b7','#4a413a')}
  H={'t':.3,'d':.3,'o':.55,'l':.3};k=.866*s;b='';g=.05
  for(r,c),(ch,q) in sorted(T.items(),key=lambda z:(z[0][0]+z[0][1],z[0][1])):
    P=lambda u,v,z=0:(round((u-v)*k,1),round((u+v)*s/2-z*s,1))
    z=H[q];top,le,ri,ink=C[q];u0,u1,v0,v1=c+g,c+1-g,r+g,r+1-g
    pg=lambda pts,col:f'<path fill="{col}" stroke="{col}" stroke-width="{s*.07}" stroke-linejoin="round" d="M'+'L'.join(f'{x} {y}' for x,y in pts)+'Z"/>'
    b+=pg([P(u0,v1,z),P(u1,v1,z),P(u1,v1),P(u0,v1)],le)+pg([P(u1,v0,z),P(u1,v1,z),P(u1,v1),P(u1,v0)],ri)+pg([P(u0,v0,z),P(u1,v0,z),P(u1,v1,z),P(u0,v1,z)],top)
    x,y=P(c+.5,r+.5,z);b+=f'<text transform="matrix(.866 .5 -.866 .5 {x} {y})" y="{s*.255}" text-anchor="middle" font-family="G" font-weight="700" font-size="{s*.72}" fill="{ink}">{ch}</text>'
  return f'<svg class="cr" style="width:{14.2*k:.0f}px" viewBox="{-6.1*k:.0f} {1.55*s:.0f} {14.2*k:.0f} {8.9*s:.0f}">{b}</svg>'
def neck(w,h,e=.09,d=78):
  a=w*e;return f"path('M{a+26:.0f} 0H{w-a-26:.0f}Q{w-a:.0f} 0 {w-a:.0f} 26C{w-a:.0f} {d*.72:.0f} {w} {d*.62:.0f} {w} {d*1.35:.0f}V{h-34}Q{w} {h} {w-34} {h}H34Q0 {h} 0 {h-34}V{d*1.35:.0f}C0 {d*.62:.0f} {a:.0f} {d*.72:.0f} {a:.0f} 26Q{a:.0f} 0 {a+26:.0f} 0Z')"
def nk(w,h,inner,cls='',e=.09,d=78):return f'<div class="nk {cls}" style="width:{w}px;height:{h}px;clip-path:{neck(w,h,e,d)}">{inner}</div>'
R=json.load(open('C:/Claude/portfolio/site/content/site.json',encoding='utf8'))['resume']
def bar(n):return '<i class="lv">'+''.join(f'<s class="{"y" if i<n else ""}"></s>' for i in range(5))+'</i>'
ICO={'AutoCAD':'autocad','Revit':'revit','3DsMax':'3dsmax','Enscape':'enscape','Lumion':'lumion','Illustrator':'illustrator','Photoshop':'photoshop','D5':'d5'}
edu='<h3>Образование</h3><b>Бакалавр архитектуры и&nbsp;градостроительства</b><p>Kimyo International University</p><p class="oc">GPA 4.07</p>'
exp='<h3>Опыт</h3><div class="ex">'+''.join(f'<div><b>{e["role"]}</b><p>{e["company"]}</p></div>' for e in R['experience'])+'</div>'
prog='<h3>Программы</h3><div class="pg">'+''.join(f'<div><img src="{S and "file:///"+S}icons/tools/{ICO[t["name"]]}.svg"><span>{t["name"]}</span>{bar(t["level"])}</div>' for t in R['tools'])+'</div>'
lan='<h3>Языки</h3><div class="la">'+''.join(f'<div><b>{t["name"]}</b><span>{t["level"]}</span></div>' for t in R['languages'])+'</div>'
# план-резюме: стены t=14, двери, окна
W,Hh=1376,700;w='#4a413a'
def wl(x1,y1,x2,y2):return f'<path stroke="{w}" stroke-width="14" d="M{x1} {y1}L{x2} {y2}"/>'
def win(x1,y1,x2,y2):
  o='';hz=y1==y2
  for k in(-5,0,5):o+=f'<path stroke="{w}" stroke-width="1.6" d="M{x1+(0 if hz else k)} {y1+(k if hz else 0)}L{x2+(0 if hz else k)} {y2+(k if hz else 0)}"/>'
  return o
X1,Y1,X2=500,316,952
plan=f'<svg class="wl" viewBox="-7 -7 {W+14} {Hh+14}" fill="none">'+wl(-7,0,150,0)+win(150,0,350,0)+wl(350,0,760,0)+win(760,0,1130,0)+wl(1130,0,W+7,0)+wl(W,0,W,440)+win(W,440,W,600)+wl(W,600,W,Hh)+wl(W+7,Hh,560,Hh)+win(560,Hh,250,Hh)+wl(250,Hh,-7,Hh)+wl(0,Hh,0,Y1+130)+wl(0,Y1+20,0,0)\
 +wl(X1,0,X1,170)+wl(X1,262,X1,Y1)+wl(0,Y1,396,Y1)+wl(488,Y1,1130,Y1)+wl(1222,Y1,W,Y1)+wl(X2,Y1,X2,500)+wl(X2,592,X2,Hh)\
 +f'<g stroke="#c99d6a" stroke-width="2.5"><path d="M{X1} 262H{X1-92}A92 92 0 0 1 {X1} 170"/><path d="M488 {Y1}V{Y1+92}A92 92 0 0 1 396 {Y1}"/><path d="M1222 {Y1}V{Y1+92}A92 92 0 0 1 1130 {Y1}"/><path d="M{X2} 592H{X2+92}A92 92 0 0 0 {X2} 500"/><path d="M0 {Y1+130}H-0"/></g><path stroke="#c99d6a" stroke-width="2.5" d="M0 {Y1+20}H110A110 110 0 0 1 0 {Y1+130}"/></svg>'
res=f'<div class="rs"><div class="nm"><h1>Умид Шамсиддинов</h1><p>Архитектор-проектировщик и&nbsp;дизайнер интерьеров, Ташкент</p></div><div class="pn">{plan}<div class="rm" style="left:44px;top:40px;width:400px">{edu}</div><div class="rm" style="left:{X1+44}px;top:40px;width:800px">{exp}</div><div class="rm" style="left:150px;top:{Y1+52}px;width:770px">{prog}</div><div class="rm" style="left:{X2+118}px;top:{Y1+110}px;width:270px">{lan}</div></div></div>'
PR=[('nurafshon','Квартира Nurafshon','Интерьер квартиры'),('datacentr','Центр обработки данных','Навесной фасад из кассет АКП'),('nukus','Жилой комплекс Nukus','Навесной фасад жилой башни')]
def pc(i,on,w=430,h=560):
  n,t,k=PR[i];return f'<div class="pc">'+nk(w,h,f'<h3>{t}</h3><div class="pl"><img src="img/{"m" if on else "p"}-{n}.png"></div>','on' if on else '')+f'<p>{k}</p></div>'
pro='<div class="ps"><h1>Рабочие чертежи</h1><div class="gr">'+pc(0,0)+pc(1,1)+pc(2,0)+'</div></div>'
def nav(a,b):return f'<nav><a>{AL}Портфолио</a><span><a>{AL}{a}</a><a>{b}{AR}</a></span></nav>'
def page(n,t,k,d,facts,a,b,caps):
  sh=''.join(f'<div><img src="img/s-{n}-{j+1}.jpg"><p><b>{j+1:02d}</b>{c}</p></div>' for j,c in enumerate(caps))
  return nav(a,b)+f'<div class="hd"><div class="md"><img src="img/m-{n}.png"></div><div class="ht"><p class="kd">{k}</p><h1>{t}</h1><p class="ds">{d}</p><div class="fc">'+''.join(f'<span><b>{x}</b>{y}</span>' for x,y in facts)+f'</div></div></div><div class="sr">{sh}<i class="nx">{AR}</i></div>'
nur=page('nurafshon','Квартира Nurafshon','Интерьер квартиры · XONADON, 2025','Студия, спальня, детская и санузел. Чертежи из модели Revit: планы, электрика, потолки, развёртки всех комнат и мебель.',(('67','м²'),('38','листов'),('А3','альбомная')),'Жилой комплекс Nukus','Центр обработки данных',('Обложка','Ведомость чертежей','Обмерный план',''))
dc=page('datacentr','Центр обработки данных','Навесной фасад из кассет АКП','Генплан, раскладка кассет по фасадам и планам, узел жалюзи, листы раскроя и фасады из модели Revit. Строительство объекта ещё продолжается.',(('24','листа'),('А3','альбомная')),'Квартира Nurafshon','Жилой комплекс Nukus',('Генплан. Общие данные','Ситуационный план','Разбивочный план',''))
cov=f'<div class="cv"><img src="img/c-datacentr.jpg"><div class="pv"><a>{AL}<span><b>Квартира Nurafshon</b>Интерьер квартиры</span></a><a><span><b>Жилой комплекс Nukus</b>Навесной фасад жилой башни</span>{AR}</a></div></div>'
wk=f'<div class="wk"><div class="wb"><div><h1>Прогулка по&nbsp;квартире</h1><p>студия · спальня · детская · санузел</p></div><a class="btn">{mark(30)}Войти</a></div><div class="st">'+''.join(f'<div style="flex:{f};background-image:url(img/n{i}.jpg)"></div>' for i,f in((2,1.5),(3,1.5),(13,1.5),(17,.75),(21,.75)))+'</div></div>'
mail='<svg viewBox="0 0 120 90" style="width:138px" fill="none" stroke="#4a413a" stroke-width="7" stroke-linejoin="round"><rect x="5" y="5" width="110" height="80" rx="10"/><path d="M8 12l52 42 52-42"/></svg>'
con='<div class="ct"><h1>Связаться</h1><div class="gr">'+nk(380,430,'<h3>Telegram</h3><div class="pl"><img src="img/tg.png" style="width:150px"></div><p>@xonadon_studio</p>','on',)+nk(380,430,f'<h3>Email</h3><div class="pl">{mail}</div><p>umidshamsiddinov1404@gmail.com</p>','sd')+'</div><p class="cp">© 2026 Умид Шамсиддинов</p></div>'
def ph(x,c=''):return f'<div class="ph {c}"><div class="sc">{x}</div></div>'
phs='<div class="phs">'+ph(f'<div class="mc">{cross(28.4)}</div><p class="dn">Резюме<i></i></p>')\
 +ph(f'<h1>Умид Шамсиддинов</h1><p class="ds">Архитектор-проектировщик и&nbsp;дизайнер интерьеров, Ташкент</p><div class="mr"><div class="rm">{edu}</div><u></u><div class="rm">{exp}</div><u class="b"></u><div class="rm">{lan}</div></div>','r2')\
 +ph('<h1>Рабочие чертежи</h1>'+pc(0,1,308,322)+pc(1,0,308,322),'r3')\
 +ph(f'<nav><a>{AL}Портфолио</a></nav><div class="md"><img src="img/m-nukus.png"></div><p class="kd">Навесной фасад жилой башни</p><h1>Жилой комплекс Nukus</h1><div class="fc"><span><b>30</b>листов</span><span><b>25</b>этажей</span></div><div class="sr"><div><img src="img/s-nukus-3.jpg"></div></div>','r4')+'</div>'
P=[('01 Обложка',f'<div class="co">{cross(92)}<p class="dn">Резюме<i></i></p></div>'),('02 Резюме — план квартиры',res),('03 Проекты',pro),('04 Проект Nurafshon',nur),('05 Прогулка и рендеры',wk),('06 Проект Datacentr',dc),('07 Состав фасада',cov),('08 Контакты',con),('09 Телефон',phs)]
css=open('style.css',encoding='utf8').read()
open('Макеты.html','w',encoding='utf8').write('<!doctype html><meta charset=utf8><style>'+css+'</style>'+''.join(f'<section class="s" id="s{i}">{b}</section>' for i,(n,b) in enumerate(P)))
json.dump([n for n,_ in P],open('names.json','w',encoding='utf8'),ensure_ascii=False)
