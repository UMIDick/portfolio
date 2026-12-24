const ic={
edu:'<svg viewBox="0 0 24 24"><path d="M2 9.5 12 5l10 4.5L12 14 2 9.5Z"/><path d="M6 11.5V16c0 1.2 2.7 2.5 6 2.5s6-1.3 6-2.5v-4.5"/><path d="M22 9.5V15"/></svg>',
exp:'<svg viewBox="0 0 24 24"><path d="M4 20V8l8-4 8 4v12"/><path d="M2.5 20h19"/><path d="M9 20v-5h6v5"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/></svg>',
lang:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.300 3.800 8.500s-1.200 6.100-3.800 8.500c-2.600-2.400-3.800-5.300-3.800-8.500s1.200-6.100 3.800-8.500Z"/></svg>'};
const glass='background:var(--glass-bg);border:1px solid var(--glass-border);box-shadow:var(--glass-sheen),var(--glass-shadow);';
const V={
A:{css:`.v{display:grid;grid-template-columns:1fr 1.25fr 1fr;gap:12px}
.v>div{${glass}border-radius:18px;padding:18px 20px 20px;text-align:center;display:flex;flex-direction:column;align-items:center}
.v h2{font-size:15px;font-weight:400;letter-spacing:.2em;text-transform:uppercase;color:var(--color-accent-400);margin:0}
.v h2::after{content:"";display:block;width:56px;height:1px;margin:10px auto 0;background:linear-gradient(90deg,transparent,var(--color-accent-400),transparent)}
.v .b{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;width:100%;margin-top:10px}
.v p{margin:0}.t{font-size:22px;line-height:1.25;color:#f3f5fe}.s{font-size:16.5px;color:var(--color-neutral-400);margin-top:4px!important}
.gpa{margin-top:12px!important;padding:4px 16px;border-radius:99px;border:1px solid rgba(181,171,252,.35);color:var(--color-accent-300);font-size:16px}
.e{padding:7px 0}.e .t{font-size:19.5px}.e .s{margin-top:1px!important}.e .s b{font-weight:400;color:var(--color-accent-400)}
.l{display:flex;align-items:baseline;gap:12px;font-size:21px;padding:6px 0}.l b{font-weight:400;font-size:16.5px;color:var(--color-accent-400)}`,
html:`<div><h2>Образование</h2><div class="b"><p class="t">Бакалавр архитектуры<br>и градостроительства</p><p class="s">Kimyo International University</p><p class="gpa">GPA 4.07</p></div></div>
<div><h2>Опыт</h2><div class="b"><div class="e"><p class="t">Инженер по фасадам</p><p class="s">Archivista · <b>2 месяца, 2026</b></p></div><div class="e"><p class="t">Стажёр-архитектор</p><p class="s">GEPARD MCHJ</p></div><div class="e"><p class="t">Стажёр-визуализатор интерьеров</p><p class="s">CORNER MCHJ</p></div></div></div>
<div><h2>Языки</h2><div class="b"><p class="l">Узбекский <b>родной</b></p><p class="l">Русский <b>C1</b></p><p class="l">Английский <b>B2</b></p></div></div>`},
B:{css:`.v{${glass}border-radius:22px;display:grid;grid-template-columns:1fr 1px 1.25fr 1px 1fr;padding:22px 8px}
.v>i{background:linear-gradient(180deg,transparent,rgba(181,171,252,.45),transparent)}
.v>div{padding:0 22px;text-align:center;display:flex;flex-direction:column;align-items:center}
.v h2{font-size:26px;font-weight:400;color:#f3f5fe;margin:0 0 14px;letter-spacing:.01em}
.v .b{flex:1;display:flex;flex-direction:column;justify-content:center;width:100%}
.v p{margin:0}.t{font-size:19.5px;line-height:1.3;color:var(--color-neutral-200)}.s{font-size:16px;color:var(--color-neutral-500)}
.big{font-size:44px;line-height:1;color:var(--color-accent-400);margin-top:12px!important}.big+.s{margin-top:4px}
.e{display:grid;grid-template-columns:1fr;padding:5px 0}.e+.e{border-top:1px solid rgba(255,255,255,.07)}
.ls{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.ls .big{font-size:34px;margin:0!important;height:40px;display:flex;align-items:center;justify-content:center}.ls .sm{font-size:22px}`,
html:`<div><h2>Образование</h2><div class="b"><p class="t">Бакалавр архитектуры и градостроительства</p><p class="s">Kimyo International University</p><p class="big">4.07</p><p class="s">GPA</p></div></div><i></i>
<div><h2>Опыт</h2><div class="b"><div class="e"><p class="t">Инженер по фасадам</p><p class="s">Archivista · 2 месяца, 2026</p></div><div class="e"><p class="t">Стажёр-архитектор</p><p class="s">GEPARD MCHJ</p></div><div class="e"><p class="t">Стажёр-визуализатор интерьеров</p><p class="s">CORNER MCHJ</p></div></div></div><i></i>
<div><h2>Языки</h2><div class="b"><div class="ls"><div><p class="big sm">родной</p><p class="s">Узбекский</p></div><div><p class="big">C1</p><p class="s">Русский</p></div><div><p class="big">B2</p><p class="s">Английский</p></div></div></div></div>`},
C:{css:`.v{display:grid;grid-template-columns:1fr 1.25fr 1fr;gap:12px;margin-top:26px}
.v>div{${glass}position:relative;border-radius:18px;padding:36px 20px 18px;text-align:center;display:flex;flex-direction:column;align-items:center;background:linear-gradient(180deg,rgba(145,132,217,.16),rgba(255,255,255,.04) 55%)}
.ic{position:absolute;top:-26px;left:50%;margin-left:-26px;width:52px;height:52px;border-radius:50%;display:grid;place-items:center;background:#2d2b4a;border:1px solid rgba(181,171,252,.45);box-shadow:0 6px 20px rgba(6,7,14,.5)}
.ic svg{width:26px;height:26px;fill:none;stroke:var(--color-accent-300);stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
.v h2{font-size:23px;font-weight:400;color:#f3f5fe;margin:0}
.v .b{flex:1;display:flex;flex-direction:column;justify-content:center;width:100%;margin-top:8px}
.v p{margin:0}.t{font-size:19.5px;line-height:1.28;color:var(--color-neutral-200)}.s{font-size:16px;color:var(--color-neutral-400)}
.e{padding:5px 0}.now{color:var(--color-accent-400)}
.l{display:grid;grid-template-columns:1fr auto;font-size:18.5px;padding:3px 0 0;text-align:left}.l b{font-weight:400;color:var(--color-accent-400);font-size:16.5px}
.bar{height:3px;border-radius:3px;background:rgba(255,255,255,.1);margin:4px 0 7px;overflow:hidden}.bar i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#796cbf,#d2cefd)}`,
html:`<div><span class="ic">${ic.edu}</span><h2>Образование</h2><div class="b"><p class="t">Бакалавр архитектуры<br>и градостроительства</p><p class="s" style="margin-top:6px">Kimyo International University</p><p class="s now" style="margin-top:6px;font-size:19px">GPA 4.07</p></div></div>
<div><span class="ic">${ic.exp}</span><h2>Опыт</h2><div class="b"><div class="e"><p class="t">Инженер по фасадам</p><p class="s now">Archivista · 2 месяца, 2026</p></div><div class="e"><p class="t">Стажёр-архитектор</p><p class="s">GEPARD MCHJ</p></div><div class="e"><p class="t">Стажёр-визуализатор интерьеров</p><p class="s">CORNER MCHJ</p></div></div></div>
<div><span class="ic">${ic.lang}</span><h2>Языки</h2><div class="b" style="max-width:250px"><p class="l">Узбекский <b>родной</b></p><div class="bar"><i style="width:100%"></i></div><p class="l">Русский <b>C1</b></p><div class="bar"><i style="width:83%"></i></div><p class="l">Английский <b>B2</b></p><div class="bar"><i style="width:66%"></i></div></div></div>`}};
export default V;
