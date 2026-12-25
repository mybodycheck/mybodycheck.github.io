{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
let logAll=false;
const esc=s=>String(s??'').replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
const dstr=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
/* late risers and night shift: the day starts 4 hours before wake-up, so 2 am still counts as the same day */
const today=()=>{let off=0;try{const w=wakeMin();if(w>=540)off=w-240}catch(e){}return dstr(new Date(Date.now()-off*60000))};
const shift=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return dstr(d)};
const avg=(a,f)=>{const v=a.map(f).filter(x=>x!=null&&!Number.isNaN(x));return v.length?v.reduce((s,x)=>s+x,0)/v.length:null};
let toastT;function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),2000)}

/* ---------- language (English / 日本語) ----------
   All text is written in English. When Japanese is on, every text node and placeholder/aria-label/alt
   is swapped for its Japanese version from JA (exact match) or PAT (sentences with numbers).
   The English original is kept, so switching back is instant. */
let LANG='en';try{LANG=localStorage.getItem('bc-lang')||((navigator.language||'').toLowerCase().startsWith('ja')?'ja':'en')}catch(e){}
const LOC=()=>LANG==='ja'?'ja-JP':'en-GB';
const JA=window.BC_JA||{};
const VJ={better:'よくなった',same:'変わらない',worse:'悪くなった','itchy or red':'かゆい・赤い',today:'今日',yesterday:'昨日'};
const PAT=[
 [/^(Good morning|Good afternoon|Good evening)(?:, (.+))?$/,m=>({'Good morning':'おはようございます','Good afternoon':'こんにちは','Good evening':'こんばんは'}[m[1]])+(m[2]?`、${m[2]}さん`:'')],
 [/^(\d+) of (\d+) · (.+) L$/,m=>`${m[1]}/${m[2]}杯 · ${m[3]} L`],[/^(\d+) more by (\d+:\d+)$/,m=>`${m[2]}までにあと${m[1]}杯`],[/^Next after (\d+:\d+)$/,m=>`次は${m[1]}以降`],
 [/^Drink (\d+) glass(?:es)? of water$/,m=>`水を${m[1]}杯飲みましょう`],[/^before (\d+):00$/,m=>`${m[1]}:00までに`],[/^(\d+) steps? left$/,m=>`残り${m[1]}ステップ`],[/^(\d+) glasses left today$/,m=>`今日はあと${m[1]}杯`],
 [/^avg ([\d.]+)h$/,m=>`平均${m[1]}時間`],[/^([\d.]+)h$/,m=>`${m[1]}時間`],[/^Glass (\d+)$/,m=>`${m[1]}杯目`],[/^Face photo (.+)$/,m=>`顔写真 ${m[1]}`],
 [/^Your skin type · from (.+)$/,m=>`あなたの肌タイプ（${tr(m[1])}の記録より）`],[/^\(before ([\d.]+)\)$/,m=>`（先週 ${m[1]}）`],[/^updated (.+)$/,m=>`更新 ${m[1]}`],[/^until (.+)$/,m=>`${m[1]}まで`],
 [/^Added (.+?)(?: · (.+))?$/,m=>`追加：${VJ[m[1]]||m[1]}`+(m[2]?' · '+m[2].replace(/(better|same|worse|itchy or red) (\d+)/g,(_,w,n)=>VJ[w]+' '+n).replace(/, /g,'、'):'')]
];
(window.BC_JA_PAT||[]).forEach(x=>PAT.push(x));
function tr(s){if(LANG!=='ja'||s==null)return s;const k=String(s).trim();if(!k)return s;let j=JA[k];if(j==null)for(const [re,f] of PAT){const m=k.match(re);if(m){j=f(m);break}}return j==null?s:String(s).replace(k,j)}
const T=tr;
const ORIG=new WeakMap(),ATTRS=['placeholder','aria-label','alt','title'];
function trNode(n){if(n.nodeType===3){const p=n.parentNode;if(!p||/^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName)||(p.closest&&p.closest('[data-notr]')))return;let o=ORIG.get(n);if(o==null){o=n.data;ORIG.set(n,o)}const v=tr(o);if(n.data!==v)n.data=v;return}
 if(n.nodeType!==1||/^(SCRIPT|STYLE)$/.test(n.nodeName)||n.hasAttribute('data-notr'))return;
 for(const a of ATTRS){if(n.hasAttribute(a)){const k='bcEn'+a.replace(/-/g,'');if(n.dataset[k]==null)n.dataset[k]=n.getAttribute(a);const v=tr(n.dataset[k]);if(n.getAttribute(a)!==v)n.setAttribute(a,v)}}
 n.childNodes.forEach(trNode)}
function trAll(){trNode(document.body);document.documentElement.lang=LANG;$$('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.lang===LANG))}
new MutationObserver(ms=>{if(LANG!=='ja')return;ms.forEach(m=>m.addedNodes.forEach(trNode))}).observe(document.body,{childList:true,subtree:true});

/* ---------- state ---------- */
let profile={},products={},entries={},checks={},photos={};
/* region: Japan users see Japanese food and Japan clinics; everyone else sees Indian food and general words */
const TZ=(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){return''}})();
const region=()=>profile.region||(TZ==='Asia/Tokyo'?'japan':TZ==='Asia/Kolkata'||TZ==='Asia/Calcutta'?'india':LANG==='ja'?'japan':'other');
const inJP=()=>region()==='japan';
/* English outside Japan: drop Japanese words in brackets and Japan-only prices */
function loc(x){if(typeof x!=='string')return x;const J=inJP();
 x=x.replace(/₹([\d,]+) \/ ¥([\d,]+)/g,(m,a,b)=>J?'¥'+b:'₹'+a);if(LANG==='ja')return x;
 /* v11.5: English never shows Japanese script, in any country */
 x=x.replace(/\s*[（(][^)）]*[\u3040-\u30ff\u4e00-\u9fff][^)）]*[)）]/g,'').replace(/,? ?[\u3040-\u30ff\u4e00-\u9fff]+$/,', see a gastroenterologist');if(J)return x;
 if(region()==='other')x=x.replace(/curd \(plain yogurt\)/g,'plain yogurt').replace(/curd \(dahi\)/g,'plain yogurt (dahi)').replace(/\bcurd\b(?! rice)/g,'plain yogurt').replace(/\bCurd,/g,'Plain yogurt,');
 return x.replace(/\s*[（(][^)）]*[\u3040-\u30ff\u4e00-\u9fff][^)）]*[)）]/g,'').replace(/,? ?[\u3040-\u30ff\u4e00-\u9fff]+$/,', see a gastroenterologist').replace(/Indian and Japanese dishes/g,'Indian home dishes').replace(/ \+ Japanese/g,'')}
let auth=null,db=null,uid=null,user=null,unsub=null,first=false,guest=false,triedAnon=false;
try{guest=localStorage.getItem('bc-guest')==='1';profile=JSON.parse(localStorage.getItem('bc-profile')||'{}');products=JSON.parse(localStorage.getItem('bc-products')||'{}');entries=JSON.parse(localStorage.getItem('bc-entries')||'{}');checks=JSON.parse(localStorage.getItem('bc-checks')||'{}');photos=JSON.parse(localStorage.getItem('bc-photos')||'{}')}catch(e){}
function localSave(){try{localStorage.setItem('bc-profile',JSON.stringify(profile));localStorage.setItem('bc-products',JSON.stringify(products));localStorage.setItem('bc-entries',JSON.stringify(entries));localStorage.setItem('bc-checks',JSON.stringify(checks));const pp={};Object.keys(photos).sort().slice(-30).forEach(k=>pp[k]=photos[k]);localStorage.setItem('bc-photos',JSON.stringify(pp))}catch(e){}}
const store=()=>db&&uid?db.collection('data/users/'+uid):null;
async function put(id,obj){const c=store();if(!c)return;try{await c.doc(id).set(obj)}catch(e){toast('Saved on this device. Will sync later.')}}
async function saveEntry(d,patch){entries[d]={date:d,...(entries[d]||{}),...patch};localSave();renderAll();await put('e-'+d,entries[d])}
const sorted=()=>Object.values(entries).sort((a,b)=>a.date<b.date?-1:1);


/* ---------- motion helpers ---------- */
let popDrop=-1,lastScore=-1;
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function countUp(el,to){const t0=performance.now(),d=800;const step=t=>{const k=Math.min(1,(t-t0)/d),e=1-Math.pow(1-k,3);el.textContent=Math.round(to*e);if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step)}
function burst(anchor){if(calm()||!anchor||anchor.offsetParent===null)return;const r=anchor.getBoundingClientRect(),b=document.createElement('div');b.className='burst';b.style.left=(r.left+r.width/2)+'px';b.style.top=(r.top+r.height/2)+'px';
 const cols=['#2A86AE','#D0668A','#3E8B5C','#3D55A3','#E0A23A','#A23D63'];for(let i=0;i<18;i++){const a=i/18*Math.PI*2,dist=60+Math.random()*50,s=document.createElement('i');s.style.background=cols[i%cols.length];s.style.setProperty('--dx',Math.cos(a)*dist+'px');s.style.setProperty('--dy',Math.sin(a)*dist+'px');s.style.animationDelay=(Math.random()*.08)+'s';b.appendChild(s)}
 document.body.appendChild(b);setTimeout(()=>b.remove(),1100)}

/* ---------- screens ---------- */
function chrome(on){$('.tabbar').hidden=!on;$('#top').hidden=!on;$('.side').hidden=!on;$('#fab').hidden=!on;document.body.classList.toggle('pub',!on)}
function screen(name){chrome(true);$('#boot').hidden=name!=='boot';$('#auth').hidden=name!=='auth';$('#app').hidden=name!=='app'}
let view='today';
let ringAnim=true;
function go(v){document.body.dataset.view=v;const changed=view!==v||!$('[data-view='+v+']').classList.contains('enter');view=v;$$('main .view').forEach(s=>{s.hidden=s.dataset.view!==v;if(s.dataset.view===v&&changed){s.classList.remove('enter');void s.offsetWidth;s.classList.add('enter')}});
 if(v==='today'&&changed){ringAnim=true;renderToday()}
 const tabOf={caredetail:'care',skin:'care',log:'today',plans:'me',admin:'me',privacy:'me',about:'me',onboard:'today'}[v]||v;
 $$('.tabbar button,#sidenav button').forEach(b=>b.dataset.tab===tabOf?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 if(v==='caredetail')renderCareDetail();if(v==='food')renderFood();if(v==='care')renderCare();if(v==='insights')renderStreak();
 window.scrollTo(0,0);if(v==='log')fillLog();if(v==='admin')loadAdmin();drawCharts()}
$('#sidenav').innerHTML=$('.tabbar').innerHTML;
[$('.tabbar'),$('#sidenav')].forEach(n=>n.addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)go(b.dataset.tab)}));
$('#sideMe').addEventListener('click',()=>go('me'));
$('#avatarBtn').addEventListener('click',()=>go('me'));
let backTo='me';
document.addEventListener('click',e=>{const p=e.target.closest('[data-go=privacy],[data-go=about]');if(p){if(!$('#auth').hidden){backTo='auth';screen('app');chrome(false)}else if(view!=='privacy'&&view!=='about')backTo=view;go(p.dataset.go);scrollTo(0,0);return}
 if(e.target.closest('[data-back]')){if(backTo==='auth'&&!user&&!guest){screen('auth')}else go(view==='admin'?'me':backTo)}});
addEventListener('scroll',()=>$('#top').classList.toggle('scrolled',scrollY>4),{passive:true});

/* ---------- chips & scales ---------- */
/* a chip item is 'Value' or ['Value','Label shown']; the saved value is always the English value */
const STAGES=['Pregnant','New mother (baby under 1)','Breastfeeding'];
const stage=()=>isMan()||profile.sex==='Prefer not to say'?[]:(profile.stage||(profile.feed?['Breastfeeding']:[]));
const newMom=()=>stage().includes('New mother (baby under 1)');
const mumCare=()=>stage().includes('Pregnant')||stage().includes('Breastfeeding');
function chips(id,items,single){const el=$('#'+id);el.innerHTML=items.map(t=>{const [v,l]=Array.isArray(t)?t:[t,t];return`<button type="button" class="chip" data-val="${esc(v)}" aria-pressed="false">${esc(l)}</button>`}).join('');
 el.addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;const on=b.getAttribute('aria-pressed')!=='true';if(single===2&&!on)return;if(single)el.querySelectorAll('.chip').forEach(c=>c.setAttribute('aria-pressed','false'));b.setAttribute('aria-pressed',on);el.dispatchEvent(new Event('change'))})}
const picked=id=>$$('#'+id+' .chip[aria-pressed=true]').map(b=>b.dataset.val);
const setPicked=(id,v)=>$$('#'+id+' .chip').forEach(b=>b.setAttribute('aria-pressed',(v||[]).includes(b.dataset.val)));
function scale(id,opts){const el=$('#'+id);el.innerHTML=opts.map(([v,n,l])=>`<button type="button" data-v="${v}" aria-pressed="false"><b>${n}</b>${l}</button>`).join('');
 el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const on=b.getAttribute('aria-pressed')!=='true';el.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed','false'));b.setAttribute('aria-pressed',on)})}
const scaleVal=id=>{const b=$('#'+id+' button[aria-pressed=true]');return b?+b.dataset.v:null};
const setScale=(id,v)=>$$('#'+id+' button').forEach(b=>b.setAttribute('aria-pressed',v!=null&&+b.dataset.v===v));
scale('acne',[[0,0,'Clear'],[1,1,'Few'],[2,2,'Some'],[3,3,'Many'],[4,4,'Lots'],[5,5,'Severe']]);
scale('back',[[0,0,'None'],[2,2,'Mild'],[4,4,'Medium'],[6,6,'Strong'],[8,8,'Severe'],[10,10,'Worst']]);
scale('energy',[[1,1,'Drained'],[2,2,'Tired'],[3,3,'OK'],[4,4,'Good'],[5,5,'Great']]);
chips('areas',['Cheeks','Jaw','Chin','Forehead','Nose']);chips('hair',[['Low','Little'],'Normal','High','Very high'],1);chips('teeth',['Fine','Sensitive','Gums bleed','Tooth pain']);
chips('lips',['Fine','Dry','Cracked','Bleeding'],1);chips('period',['On my period']);chips('poop',['None','Hard','Normal','Loose'],1);chips('bloat',[['No','Not at all'],'A little','A lot'],1);$('#logMore').addEventListener('click',()=>{logAll=true;$$('#acne,#areas,#back,#hair,#lips,#teeth').forEach(x=>{x.hidden=false;x.previousElementSibling.hidden=false});$('#logMore').hidden=true});
chips('ferm',['Curd (dahi)','Buttermilk (chaas)','Idli or dosa','Yogurt','Natto','Miso','Tsukemono','Kimchi']);
/* gender: period features only for women, or for anyone who picks "Periods" themselves. Men never see them. */
const SEXES=['Woman','Man','Prefer not to say'];
const isMan=()=>profile.sex==='Man';
const periodOn=()=>profile.sex==='Woman'||(!profile.sex&&(profile.concerns||[]).includes('Periods'));
function applySex(pre,user){const sx=picked(pre?'obSex':'sex')[0],man=sx==='Man';
 const pc=$(`#${pre?'obConcerns':'concerns'} .chip[data-val="Periods"]`);if(pc){pc.hidden=sx!=='Woman';if(sx!=='Woman')pc.setAttribute('aria-pressed','false')}
 const fr=$(pre?'#obFeedRow':'#feedRow');if(fr)fr.hidden=sx!=='Woman';if(fr&&sx!=='Woman'){$$(`#${pre?'obFeed':'feed'} .chip`).forEach(c=>c.setAttribute('aria-pressed','false'));fixNone(pre?'obFeed':'feed')}}
/* old "Body ache" choice is now part of "Back or body pain" */
/* wake-up stepper: [-] 8:00 [+], 30-minute steps, hold to go faster */
const toMin=w=>{const [a,b]=String(w||'6:30').split(':').map(Number);return(((a||0)*60+(b||0))%1440+1440)%1440};
const toWake=m=>{m=((m%1440)+1440)%1440;return Math.floor(m/60)+':'+String(m%60).padStart(2,'0')};
function showWake(id,m){const el=$('#'+id);el.dataset.v=toWake(m);$('#'+id+' output').textContent=hm(m);
 const night=m>=13*60||m<4*60;$('#'+id+'Hint').textContent=T('Bedtime')+' '+hm(m-480);
 $$('#'+id+'Mode button').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.mode==='night')===night))}
function setWake(id){showWake(id,toMin(profile.wake||'6:30'))}
function wakeVal(id){return $('#'+id).dataset.v||profile.wake||'6:30'}
['wake','obWake'].forEach(id=>$('#'+id+'Mode').addEventListener('click',e=>{const b=e.target.closest('[data-mode]');if(!b)return;const cur=toMin($('#'+id).dataset.v||profile.wake),night=cur>=13*60||cur<4*60;
 if(b.dataset.mode==='night'&&!night)showWake(id,15*60);else if(b.dataset.mode==='day'&&night)showWake(id,7*60)}));
['wake','obWake'].forEach(id=>{const el=$('#'+id);let tm=null,n=0;
 const step=d=>showWake(id,toMin(el.dataset.v||profile.wake)+d);
 const stop=()=>{clearTimeout(tm);tm=null};
 el.querySelectorAll('button').forEach(b=>{const d=+b.dataset.d;
  b.addEventListener('pointerdown',e=>{e.preventDefault();n=0;step(d);const rep=()=>{n++;step(d);tm=setTimeout(rep,n>6?70:140)};tm=setTimeout(rep,420)});
  ['pointerup','pointerleave','pointercancel'].forEach(t=>b.addEventListener(t,stop));
  b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();step(d)}})})});
function fixConcerns(){const c=profile.concerns;if(c&&c.includes('Body ache'))profile.concerns=[...new Set(c.map(x=>x==='Body ache'?'Back pain':x))]}
const REGIONS=[['japan','Japan'],['india','India'],['other','Other country']];
const DIETS=['Vegetarian','Eggetarian',['Non-veg','Veg + non-veg'],'Jain'],CONCERNS=['Acne','Dry skin','Hair fall','Chapped lips',['Back pain','Back or body pain'],'Teeth','Tummy','Tiredness','Manage weight','Periods'],WAKES=['5:30','6:00','6:30','7:00','7:30','8:00','9:00','10:00','11:00','12:00',['other','Night shift / other time']];
chips('feed',['None of these',...STAGES]);chips('sex',SEXES,2);chips('diet',DIETS,2);chips('cuisine',['Indian','Japanese','Both'],2);chips('region',REGIONS,2);chips('concerns',CONCERNS);chips('slept',['Under 5h','5–6h','6–7h','7–8h','8h+'],1);
const EXS=['None','Walk','Yoga','Gym'];chips('obEx',EXS,1);chips('ex',EXS,1);chips('obExWhen',['After waking up','Before dinner'],2);chips('exWhen',['After waking up','Before dinner'],2);
const exRow=pre=>{const v=picked(pre?'obEx':'ex')[0];$(pre?'#obExWhenRow':'#exWhenRow').hidden=!v||v==='None';if(v&&v!=='None'&&!picked(pre?'obExWhen':'exWhen')[0])setPicked(pre?'obExWhen':'exWhen',['After waking up'])};
$('#obEx').addEventListener('click',()=>setTimeout(()=>exRow(1),0));$('#ex').addEventListener('click',()=>setTimeout(()=>exRow(0),0));
chips('obDiet',DIETS,2);chips('obSex',SEXES,2);chips('obCuisine',['Indian','Japanese','Both'],2);chips('obRegion',REGIONS,2);chips('obConcerns',CONCERNS);chips('obFeed',['None of these',...STAGES]);
/* v9.7: Pregnant can't be ticked together with New mother / Breastfeeding */
const fixNone=id=>{const any=$$(`#${id} .chip`).some(o=>o.dataset.val!=='None of these'&&o.getAttribute('aria-pressed')==='true');$(`#${id} .chip[data-val="None of these"]`).setAttribute('aria-pressed',String(!any))};
['feed','obFeed'].forEach(id=>$('#'+id).addEventListener('click',e=>{const c=e.target.closest('.chip');if(!c)return;setTimeout(()=>{const v=c.dataset.val;
 if(v==='None of these'){$$(`#${id} .chip`).forEach(o=>o.setAttribute('aria-pressed',String(o===c)));return}
 if(c.getAttribute('aria-pressed')==='true')$$(`#${id} .chip`).forEach(o=>{if(o!==c&&o.dataset.val!=='None of these'&&((v==='Pregnant')!==(o.dataset.val==='Pregnant')))o.setAttribute('aria-pressed','false')});
 fixNone(id)},0)}));chips('gpPlan',['Free','Gold','Platinum','Diamond'],1);setPicked('gpPlan',['Gold']);
$$('.stepper[data-k]').forEach(s=>s.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const o=s.querySelector('output');o.value=o.textContent=Math.max(0,Math.min(15,(+o.textContent||0)+ +b.dataset.d))}));

/* ---------- plan logic ---------- */
const SL={'Under 5h':4.5,'5–6h':5.5,'6–7h':6.5,'7–8h':7.5,'8h+':8.5};
const hm24=m=>{m=(m%1440+1440)%1440;return Math.floor(m/60)+':'+String(m%60).padStart(2,'0')};
const hm=m=>{m=(m%1440+1440)%1440;if(LANG==='ja')return hm24(m);const h=Math.floor(m/60),mm=String(m%60).padStart(2,'0');return((h+11)%12+1)+':'+mm+(h<12?' AM':' PM')};
/* a time range: "9:00–9:30 PM" (same half of the day) or "11:30 PM–12:00 AM" */
const hmr=(a,b)=>{if(b==null)return hm(a);const A=hm(a),B=hm(b);if(LANG!=='ja'&&A.slice(-2)===B.slice(-2))return A.slice(0,-3)+'–'+B;return A+'–'+B};
const glasses=()=>Math.round(Math.min(3500,Math.max(1500,(profile.weight||55)*33+(stage().includes('Breastfeeding')?700:stage().includes('Pregnant')?300:0)))/250);
/* ---------- v9: the person's own day (wake time can be anything, including night shift) ---------- */
function wakeMin(){const [a,b]=String(profile.wake||'6:30').split(':').map(Number);return ((a||0)*60+(b||0))%1440}
const bedMin=()=>(wakeMin()-480+1440)%1440;
const nowMin=()=>{const d=new Date();return d.getHours()*60+d.getMinutes()};
const sinceWake=()=>(nowMin()-wakeMin()+1440)%1440;
const wantWeight=()=>(profile.concerns||[]).includes('Manage weight');
/* water: 5 slots across the first 15 waking hours */
const SLOTS=[[0,180],[180,360],[360,540],[540,720],[720,900]];
function waterPlan(){const G=glasses(),per=SLOTS.map((_,i)=>Math.floor(G/5)+(i<G%5?1:0)),sw=sinceWake(),cur=SLOTS.findIndex(x=>sw>=x[0]&&sw<x[1]);let by=0;per.forEach((n,i)=>{if(i<=cur)by+=n});if(cur<0&&sw>=900&&sw<960)by=G;return{G,cur,by,end:cur>=0?hm(wakeMin()+SLOTS[cur][1]):null}}
function dayPlan(){const W=wakeMin(),B=bedMin(),day=W>=240&&W<720,ex=profile.ex&&profile.ex!=='None'?profile.ex:null,am=ex&&(profile.exWhen||'After waking up')!=='Before dinner';
 /* v11.3: morning exercise or an early wake-up moves breakfast later; day-time lunch is never before 12:00.
    Dinner: 6:30 PM (6:00 PM if managing weight) or 3 h before bed, at least 4 h after lunch. Night shift stays relative to wake. */
 const early=day&&W<390,bf=am?(ex==='Gym'?W+120:ex==='Yoga'?W+90:W+75):early?W+75:W+45;
 const L=day?Math.max(W+330,720,bf+180):W+330;
 let dn;if(day){const Bl=B<W?B+1440:B;dn=Math.min(Bl-(wantWeight()?210:180),wantWeight()?1080:1110);dn=Math.max(dn,L+240)}else dn=B-(wantWeight()?210:180);
 let sn=day?Math.round((L+(dn<L?dn+1440:dn))/2/15)*15:W+510;
 const P=[{m:W,ic:'☀',t:'Wake up: 2 glasses of water'}];
 if(am){if(ex==='Gym')P.push({m:W+15,ic:'🍌',t:'Small snack before the gym (a banana or a few nuts)'},{m:W+45,ic:'🏋',t:'Gym'});
  else if(ex==='Yoga')P.push({m:W+20,ic:'🧘',t:'Yoga, best on an empty stomach'});
  else P.push({m:W+20,ic:'🚶',t:'Morning walk, 20–30 minutes'})}
 else if(early)P.push({m:W+20,ic:'🚶',t:'Short morning walk or stretch'});
 P.push({m:bf,ic:'🍳',t:am&&ex==='Gym'?'Breakfast with protein':'Breakfast',k:'b'},{m:bf+105,ic:'💧',t:'Water: 1–2 glasses'},
  {m:L,ic:'🍛',t:'Lunch, then a 10-minute walk',k:'l'},{m:sn,ic:'🍎',t:ex&&!am?'Snack and water':'Snack, water and a stretch',k:'s'});
 if(ex&&!am){const em=Math.max(sn+60,dn-90);P.push({m:em,ic:ex==='Gym'?'🏋':ex==='Yoga'?'🧘':'🚶',t:ex==='Gym'?'Gym':ex==='Yoga'?'Yoga':'Evening walk, 20–30 minutes'})}
 P.push({m:dn,e:dn+30,ic:'🍲',t:'Light dinner',k:'d'});
 if(!(ex&&!am))P.push({m:dn+40,ic:'🚶',t:'10-minute walk after dinner'});
 P.push({m:B-90,ic:'💧',t:'Last water of the day'},{m:B-30,ic:'🌙',t:'Wind down: phone away, night skincare'},{m:B,ic:'😴',t:'Bedtime'});
 return P.map(x=>({...x,m:(x.m+1440)%1440,r:(x.m-W+2880)%1440})).sort((a,b)=>a.r-b.r)}
function renderDay(){const L=dayPlan(),sw=sinceWake();let cur=-1;L.forEach((x,i)=>{if(x.r<=sw)cur=i});const nx=L[cur+1];
 $('#dayline').innerHTML=L.map((x,i)=>`<li class="${i<cur?'past':i===cur?'now':''}"><b>${hmr(x.m,x.e)}</b><span class="dic" aria-hidden="true">${x.ic}</span><span>${T(x.t)}</span></li>`).join('');
 $('#dayNext').textContent=nx?T('Next:')+' '+T(nx.t.split(':')[0].split(',')[0])+' · '+hm(nx.m):''}
function skinType(e){if(!e)return null;const m=e.moist,o=e.oil,to=e.toil;if(m==null&&o==null&&to==null)return null;
 const cO=o!=null&&o>30,tO=to!=null&&to>30,cD=m!=null&&m<35;
 if(tO&&!cO)return['Combination','Oily forehead and nose, normal or dry cheeks. Light gel on the T-zone, richer cream on the cheeks.'];
 if(cO&&cD)return['Dehydrated oily','Makes oil but lacks water. Light oil-free moisturiser, gentle cleanser, no harsh scrubs.'];
 if(cO)return['Oily','Gentle foaming cleanser and light gel moisturiser. Oily skin gets acne more easily.'];
 if(cD)return['Dry','Creamy cleanser and a richer moisturiser. Avoid very hot water.'];
 return['Normal','Balanced skin. Keep it simple: gentle wash, moisturiser, sunscreen.']}
const skinName=t=>t?t+' skin':'';
const lastSkin=()=>sorted().reverse().find(e=>e.moist!=null||e.oil!=null||e.toil!=null);
function routine(){const st=skinType(lastSkin()),t=st?st[0]:(profile.concerns||[]).includes('Dry skin')?'Dry':null,L=sorted().reverse()[0],acne=(L&&L.acne>=2)||(profile.concerns||[]).includes('Acne');
 const clean={Dry:'Lukewarm water or a mild cream cleanser',Oily:'Gentle foaming cleanser, no scrub',Combination:'Gentle foaming cleanser, mainly forehead and nose','Dehydrated oily':'Gentle low-foam cleanser'}[t]||'Gentle cleanser';
 const moist={Dry:'Rich cream with ceramides',Oily:'Light oil-free gel moisturiser',Combination:'Gel on T-zone, cream on cheeks','Dehydrated oily':'Hydrating gel with hyaluronic acid'}[t]||'Light moisturiser';
 const am=[clean,moist,'Sunscreen SPF 30+, even when cloudy'],pm=['Wash off sunscreen and makeup'];
 if(acne)pm.push('Acne care: salicylic or azelaic acid, 2–3 nights a week'+(mumCare()?' (ask your doctor first while pregnant or breastfeeding)':''));
 pm.push(moist,'Clean pillowcase twice a week');
 if((profile.concerns||[]).includes('Chapped lips')){am.push('Lip balm, fragrance-free');pm.push('Lip balm, fragrance-free')}
 return{am,pm,type:t,acne}}
function computeScore(){const t=entries[today()]||{},w=waterPlan(),r=routine();
 const water=Math.min(1,(t.water||0)/w.G),log=t.energy!=null||t.acne!=null||t.back!=null||t.poop?1:0;
 const sk=((t.am||[]).length/r.am.length+(t.pm||[]).length/r.pm.length)/2,sleep=t.sleep!=null?Math.min(1,t.sleep/7.5):0;
 return{parts:[['Water',water,'var(--water)',`${t.water||0}/${w.G}`,'c-water'],['Check-in',log,'var(--body)',log?'Done':'Not yet','log'],['Skincare',sk,'var(--skin)',`${(t.am||[]).length+(t.pm||[]).length}/${r.am.length+r.pm.length}`,'c-skin'],['Sleep',sleep,'var(--sleep)',t.sleep!=null?t.sleep+'h':'Not yet','c-sleep']],score:Math.round((water*.35+log*.25+sk*.2+sleep*.2)*100)}}

/* ---------- render: Today ---------- */
function arc(cx,cy,r,a0,a1){const p=a=>[cx+r*Math.cos((a-90)*Math.PI/180),cy+r*Math.sin((a-90)*Math.PI/180)],[x0,y0]=p(a0),[x1,y1]=p(a1);return`M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1-a0>180?1:0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`}
function renderToday(){const now=new Date(),h=now.getHours();
 const nm=(user&&user.displayName||profile.name||'').split(' ')[0];
 $('#hiName').textContent=(h<12?'Good morning':h<18?'Good afternoon':'Good evening')+(nm?', '+nm:'');
 $('#hiDate').textContent=now.toLocaleDateString(LOC(),{weekday:'long',day:'numeric',month:'long'});
 const ini=((nm||(user&&user.email)||'')[0]||'').toUpperCase(),icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.3-3.6 4.2-5.2 7.5-5.2s6.2 1.6 7.5 5.2"/></svg>';
 ['#avatarBtn','#meAv','#sideAv'].forEach(q=>$(q).innerHTML=ini?esc(ini):icon);
 $('#sideName').textContent=(user&&user.displayName)||profile.name||(guest?'Guest':'You');$('#sideEmail').textContent=user&&user.email?user.email:guest?'Saved in this browser':'';
 const {parts,score}=computeScore();$('#score').textContent=score;
 let g='';parts.forEach(([,v,c],i)=>{const a0=i*90+4,a1=i*90+86;g+=`<path d="${arc(75,75,62,a0,a1)}" fill="none" stroke="#F0DCE4" stroke-width="13" stroke-linecap="round"/>`;if(v>0.02)g+=`<path class="arcfill" pathLength="1" d="${arc(75,75,62,a0,a0+(a1-a0)*Math.min(1,v))}" fill="none" stroke="${c}" stroke-width="13" stroke-linecap="round"/>`;else g+='<g></g>'});
 $('#ring').innerHTML=g;const rg=$('#ring');rg.classList.toggle('anim',ringAnim);
 if(ringAnim&&!matchMedia('(prefers-reduced-motion: reduce)').matches){countUp($('#score'),score)}ringAnim=false;
 if(score>=100&&lastScore<100&&lastScore>=0)burst($('#ring'));lastScore=score;
 $('#legend').innerHTML=parts.map(([n,,c,val,to])=>`<button type="button" data-to="${to}"><span class="dot" style="background:${c}"></span>${n}<em>${val}</em></button>`).join('');
 const t=entries[today()]||{},w=waterPlan(),done=t.water||0,need=Math.max(0,w.by-done),r=routine();
 renderT3();
 /* water */
 $('#drops').innerHTML=Array.from({length:w.G},(_,i)=>`<button type="button" class="drop${i===popDrop?' pop':''}" data-i="${i}" aria-pressed="${i<done}" aria-label="Glass ${i+1}"><svg viewBox="0 0 34 40"><path d="M17 3c6 7.5 12 14 12 21a12 12 0 0 1-24 0c0-7 6-13.5 12-21z"/></svg></button>`).join('');
 $('#wText').textContent=`${done} of ${w.G} · ${parseFloat((done*.25).toFixed(2))} / ${parseFloat((w.G*.25).toFixed(2))} L`;
 $('#wNext').textContent=done>=w.G?'Goal reached':w.cur<0?(sinceWake()>=960?'Start with 2 glasses':'Small sips now'):need?`${need} more by ${w.end}`:`Next after ${w.end}`;renderDay();
 /* skincare */
 const pm=$('#pmBtn').getAttribute('aria-pressed')==='true',list=pm?r.pm:r.am,doneS=pm?(t.pm||[]):(t.am||[]);
 $('#sType').textContent=`${(t.am||[]).length+(t.pm||[]).length} of ${r.am.length+r.pm.length} done`;
 $('#steps').innerHTML=list.map((s,i)=>`<label><input type="checkbox" data-i="${i}" ${doneS.includes(i)?'checked':''}><span>${esc(s)}</span></label>`).join('');
 /* sleep */
 const wk=(profile.wake||'6:30').split(':').map(Number),wm=wk[0]*60+wk[1];const tt=m=>{const x=hm(m),k=x.match(/^(.*) (AM|PM)$/);return k?`${esc(k[1])}<small>${k[2]}</small>`:esc(x)};$('#slWind').innerHTML=tt(wm-510);$('#slBed').innerHTML=tt(wm-480);$('#slWake').innerHTML=tt(wm);
 const ns=wm>=720||wm<240;$('#slQ').textContent=T(ns?'My last sleep':'Last night I slept');
 const inv=Object.entries(SL).find(([,v])=>v===t.sleep);setPicked('slept',inv?[inv[0]]:[]);
 const sa=avg(sorted().slice(-7),e=>e.sleep);$('#slAvg').textContent=t.sleep!=null?(sa==null?'Logged':`avg ${sa.toFixed(1)}h`):'Tap to log';
 /* tips */
 const c=profile.concerns||[],L=sorted().slice(-7),veg=profile.diet==='Vegetarian'||profile.diet==='Jain',egg=profile.diet==='Eggetarian';
 const J=inJP(),fmT=foodMode(),tips=[['var(--gut)','Fermented food',fmT==='Japanese'?'One today: natto, miso soup or plain yogurt.':fmT==='Both'?'One today: curd (dahi), natto, miso soup or plain yogurt.':'One today: curd (dahi), buttermilk (chaas), idli or dosa.'],['var(--gut)','Fibre',fmT==='Japanese'?'Five servings of vegetables and fruit. Seaweed, mushrooms and beans count.':fmT==='Both'?'Five servings of vegetables and fruit. Dal, seaweed and mushrooms count.':'Five servings of vegetables and fruit. Dal, sprouts and salad count.'],['var(--body)','Move','A 10-minute walk after lunch helps digestion and your back.']];
 if(c.includes('Back pain')||(avg(L,e=>e.back)||0)>=3)tips.unshift(['var(--body)','Back care','Lift with bent knees and a straight back. A physio can give exercises made for you.']);
 const last=sorted().reverse()[0];if(last&&(last.poop==='Hard'||last.poop==='None'))tips.unshift(['var(--gut)','Toilet','Two extra glasses of water and a kiwi or prunes today.']);
 if(c.includes('Chapped lips'))tips.unshift(['var(--skin)','Lips','Fragrance-free lip balm, try not to lick your lips, and use a humidifier in winter.']);
 if(c.includes('Body ache'))tips.push(['var(--body)','Body ache','Gentle stretches and short walks often help. If pain is strong or lasts weeks, see a doctor.']);
 if(c.includes('Teeth'))tips.push(['var(--body)','Teeth',!J?'Calcium foods: curd, paneer, ragi, sesame (til).':veg||egg?'Calcium foods: paneer, curd, tofu, sesame, komatsuna.':'Calcium foods: tofu, small fish, yogurt, komatsuna.']);
 if(c.includes('Hair fall'))tips.push(['var(--body)','Hair',!J?(veg?'Protein at every meal: dal, paneer, sprouts. Iron: spinach, rajma, jaggery, dates.':'Protein at every meal: eggs, dal, paneer. Iron: spinach, rajma, jaggery, dates.'):veg?'Protein at every meal: dal, paneer, tofu. Iron: spinach, hijiki.':egg?'Protein at every meal: eggs, dal, paneer, tofu. Iron: spinach, hijiki.':'Protein at every meal: eggs, fish, tofu. Iron: spinach, hijiki.']);
 if(periodOn())tips.push(['var(--berry)','Period care','Warmth on your tummy and iron-rich food help on period days. Log your days in Care → Period and cycle.']);
 if(c.includes('Manage weight'))tips.unshift(['var(--gut)','Weight care',`Half your plate vegetables, a quarter protein (${profile.diet==='Non-veg'?'dal, paneer, eggs, chicken or fish':profile.diet==='Eggetarian'?'dal, paneer or eggs':'dal, paneer, tofu or sprouts'}), a quarter roti or rice. Early dinner, then a short walk.`]);
 if(c.includes('Tiredness'))tips.push(['var(--body)','Energy','A blood test for iron, B12 and vitamin D can show why you feel tired.']);
 tips.push(['var(--sleep)','Sleep','Phone away 30 minutes before bed.']);
 $('#tips').innerHTML=tips.slice(0,2).map(([col,a,b])=>`<div class="tip"><b><span class="dot" style="background:${col}"></span>${a}</b><p>${loc(b)}</p></div>`).join('')}
$('#legend').addEventListener('click',e=>{const b=e.target.closest('[data-to]');if(!b)return;const t=b.dataset.to;if(t==='log')openCheckin();else{const c=$('#'+t);if(c.tagName==='DETAILS')c.open=true;c.scrollIntoView({behavior:'smooth',block:'center'})}});
function addWater(n){const v=Math.max(0,Math.min(glasses(),((entries[today()]||{}).water||0)+n));popDrop=n>0?v-1:-1;saveEntry(today(),{water:v});popDrop=-1;if(n>0){toast(v>=glasses()?'Water goal reached':'Glass added');if(v>=glasses())burst($('#drops'))}}
$('#wPlus').addEventListener('click',()=>addWater(1));$('#wMinus').addEventListener('click',()=>addWater(-1));
$('#drops').addEventListener('click',e=>{const b=e.target.closest('.drop');if(!b)return;const i=+b.dataset.i,d=(entries[today()]||{}).water||0,nv=d===i+1?i:i+1;popDrop=nv>d?i:-1;saveEntry(today(),{water:nv});popDrop=-1;if(nv>=glasses()&&d<glasses())burst($('#drops'))});
$('#amBtn').addEventListener('click',()=>{$('#amBtn').setAttribute('aria-pressed','true');$('#pmBtn').setAttribute('aria-pressed','false');renderToday()});
$('#pmBtn').addEventListener('click',()=>{$('#pmBtn').setAttribute('aria-pressed','true');$('#amBtn').setAttribute('aria-pressed','false');renderToday()});
if(sinceWake()>=510){$('#pmBtn').setAttribute('aria-pressed','true');$('#amBtn').setAttribute('aria-pressed','false')}
$('#steps').addEventListener('change',e=>{const i=+e.target.dataset.i,k=$('#pmBtn').getAttribute('aria-pressed')==='true'?'pm':'am',cur=new Set((entries[today()]||{})[k]||[]);e.target.checked?cur.add(i):cur.delete(i);saveEntry(today(),{[k]:[...cur].sort()});const r=routine();if(e.target.checked&&cur.size>=r[k].length)burst($('#c-skin .head'))});
$('#slept').addEventListener('change',()=>{const p=picked('slept')[0];saveEntry(today(),{sleep:p?SL[p]:null});if(p)toast('Sleep saved')});

/* ---------- Log ---------- */
let logDate=today(),logPhoto=null;
function dayLabel(d){return d===today()?'Today':d===shift(today(),-1)?'Yesterday':new Date(d+'T12:00:00').toLocaleDateString(LOC(),{weekday:'short',day:'numeric',month:'short'})}
function fillLog(){const e=entries[logDate]||{};$('#dLabel').textContent=dayLabel(logDate);$('#dNext').disabled=logDate>=today();
 setScale('acne',e.acne);setScale('back',e.back);setScale('energy',e.energy);setPicked('areas',e.areas);setPicked('hair',e.hair?[e.hair]:[]);setPicked('lips',e.lips?[e.lips]:[]);setPicked('teeth',e.teeth);setPicked('period',e.period?['On my period']:[]);
 {const po=periodOn();$('#period').hidden=!po;$('#period').previousElementSibling.hidden=!po;
  const cc=profile.concerns||[],sh=(id,on)=>{$('#'+id).hidden=!on;$('#'+id).previousElementSibling.hidden=!on},
   LQ=[['acne','Acne'],['areas','Acne'],['back','Back pain'],['hair','Hair fall'],['lips','Chapped lips'],['teeth','Teeth']];
  LQ.forEach(([id,c])=>sh(id,logAll||cc.includes(c)));$('#logMore').hidden=logAll||LQ.every(([,c])=>cc.includes(c));
  const fm=foodMode(),J=['Natto','Miso','Tsukemono','Kimchi'],I=['Curd (dahi)','Buttermilk (chaas)','Idli or dosa'];
  $$('#ferm .chip').forEach(c=>{c.hidden=(fm==='Indian'&&J.includes(c.dataset.val))||(fm==='Japanese'&&I.includes(c.dataset.val))})}
 setPicked('poop',e.poop?[e.poop]:[]);setPicked('bloat',e.bloat?[e.bloat]:[]);setPicked('ferm',e.ferm);
 $$('.stepper[data-k]').forEach(s=>{const o=s.querySelector('output');o.textContent=e[s.dataset.k]??0});
 ['moist','oil','tmoist','toil'].forEach(k=>$('#'+k).value=e[k]??'');$('#note').value=e.notes||'';
 logPhoto=photos[logDate]||null;$('#phImg').hidden=!logPhoto;if(logPhoto)$('#phImg').src=logPhoto}
$('#dPrev').addEventListener('click',()=>{logDate=shift(logDate,-1);fillLog()});
$('#dNext').addEventListener('click',()=>{if(logDate<today()){logDate=shift(logDate,1);fillLog()}});
function shrink(file,max,q){return new Promise((res,rej)=>{const img=new Image();img.onload=()=>{const k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(img.src);res(c.toDataURL('image/jpeg',q))};img.onerror=rej;img.src=URL.createObjectURL(file)})}
$('#phIn').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{logPhoto=await shrink(f,360,.65);$('#phImg').src=logPhoto;$('#phImg').hidden=false}catch(x){toast('Could not use this photo')}});
const num=v=>v===''?null:Number(v);
$('#saveLog').addEventListener('click',async()=>{const p={acne:scaleVal('acne'),back:scaleVal('back'),energy:scaleVal('energy'),areas:picked('areas'),hair:picked('hair')[0]||null,lips:picked('lips')[0]||null,teeth:picked('teeth'),period:periodOn()&&picked('period').length>0,
 poop:picked('poop')[0]||null,bloat:picked('bloat')[0]||null,ferm:picked('ferm'),notes:$('#note').value.trim()};
 $$('.stepper[data-k]').forEach(s=>p[s.dataset.k]=+s.querySelector('output').textContent);['moist','oil','tmoist','toil'].forEach(k=>p[k]=num($('#'+k).value));
 if(logPhoto&&logPhoto!==photos[logDate]){photos[logDate]=logPhoto;put('p-'+logDate,{date:logDate,img:logPhoto})}
 await saveEntry(logDate,p);toast('Log saved');if(logDate===today())go('today')});

/* ---------- Skin ---------- */
const VERD=['Better','Same','Worse','Itchy or red'];let prodImg=null;
function renderSkin(){const ls=lastSkin(),st=skinType(ls);$('#skType').textContent=st?skinName(st[0]):'Not measured yet';
 $('#skTip').textContent=st?st[1]:'Optional. If you have a skin meter (a small device that measures moisture and oil), add its numbers in Check in to find your skin type.';$('#skChartCard').hidden=!ls;$('#skFrom').textContent=ls?'Your skin type · from '+dayLabel(ls.date):'Your skin type';
 const ph=Object.keys(photos).sort().reverse();$('#photos').innerHTML=ph.length?ph.map(d=>`<figure><img src="${photos[d]}" alt="Face photo ${d}"><figcaption>${d.slice(5).replace('-','/')}</figcaption></figure>`).join(''):'<p class="sub" style="grid-column:1/-1">Add a face photo in Check in to start your diary.</p>';
 const l=Object.values(products).sort((a,b)=>a.added<b.added?1:-1);
 $('#prodList').innerHTML=l.map(p=>{const rs=p.reactions||[],td=rs.find(r=>r.date===today()),bad=rs.some(r=>r.r==='Itchy or red')||rs.filter(r=>r.r==='Worse').length>=2,cnt=VERD.map(r=>[r,rs.filter(x=>x.r===r).length]).filter(x=>x[1]);
  return`<div class="prod">${p.img?`<img src="${p.img}" alt="">`:'<span class="ph"></span>'}<div><div class="spread"><b data-notr>${esc(p.name)}</b><button class="link" type="button" data-pd="${p.id}" style="font-size:13px;color:var(--muted)">Remove</button></div>
  <p class="sub">Added ${dayLabel(p.added).toLowerCase()}${cnt.length?' · '+cnt.map(([r,n])=>r.toLowerCase()+' '+n).join(', '):''}</p>
  <div class="react" style="--c:var(--skin)">${VERD.map(r=>`<button type="button" class="chip" data-p="${p.id}" data-r="${r}" aria-pressed="${!!(td&&td.r===r)}">${r}</button>`).join('')}</div>
  ${bad?'<p class="warn">Your skin reacted badly. Stop using it for now. If redness lasts over 2 days, see a dermatologist'+(inJP()?' (皮膚科)':'')+'.</p>':''}</div></div>`}).join('')}
async function saveProd(p){products[p.id]=p;localSave();renderSkin();await put(p.id,p)}
$('#pPhoto').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{prodImg=await shrink(f,200,.6);toast('Photo added')}catch(x){toast('Could not use this photo')}});
$('#pAdd').addEventListener('click',async()=>{const n=$('#pName').value.trim();if(!n){$('#pName').focus();toast('Type the product name');return}
 await saveProd({id:'prod-'+Date.now().toString(36),name:n.slice(0,80),img:prodImg,added:today(),reactions:[]});$('#pName').value='';prodImg=null;toast('Product added. Patch test for 2 days first.')});
$('#pForm').addEventListener('submit',e=>{e.preventDefault();$('#pAdd').click()});
$('#prodList').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.pd){if(!b.dataset.sure){b.dataset.sure='1';b.textContent='Sure?';return}const id=b.dataset.pd;delete products[id];localSave();renderSkin();const c=store();if(c)c.doc(id).delete().catch(()=>{});return}
 if(!b.dataset.p)return;const p={...products[b.dataset.p]};p.reactions=(p.reactions||[]).filter(r=>r.date!==today());if(b.getAttribute('aria-pressed')!=='true')p.reactions.push({date:today(),r:b.dataset.r});saveProd(p)});

/* ---------- Insights ---------- */
function renderInsights(){const a=sorted(),out=[],td=new Date(today()+'T12:00:00'),wk0=dstr(new Date(td-6*864e5)),wk1=dstr(new Date(td-13*864e5));
 if(a.length<3)out.push(['var(--muted)','Log for 3 days and patterns will show here.']);
 else{const r=a.filter(e=>e.date>=wk0),p=a.filter(e=>e.date>=wk1&&e.date<wk0),b1=avg(r,e=>e.back),b0=avg(p,e=>e.back);
  if(b1!=null)out.push(['var(--body)',`Back pain this week: <b>${b1.toFixed(1)}/10</b>`+(b0!=null?` (before ${b0.toFixed(1)})`:'')]);
  const on=a.filter(e=>e.period),off=a.filter(e=>!e.period),x=avg(on,e=>e.acne),y=avg(off,e=>e.acne);if(x!=null&&y!=null){out.push(['var(--skin)',`Acne on period days <b>${x.toFixed(1)}</b>, other days <b>${y.toFixed(1)}</b>.`+(x-y>=1?' It may follow your cycle. Tell the dermatologist.':'')])}
  const bad=a.filter(e=>e.poop==='Hard'||e.poop==='None'||e.bloat==='A lot'),good=a.filter(e=>e.poop==='Normal'&&e.bloat!=='A lot'),gx=avg(bad,e=>e.acne),gy=avg(good,e=>e.acne);if(gx!=null&&gy!=null)out.push(['var(--gut)',`Acne on hard gut days <b>${gx.toFixed(1)}</b>, good gut days <b>${gy.toFixed(1)}</b>.`+(gx-gy>=1?' Your skin may react to your gut.':'')]);
  const s1=avg(a.filter(e=>e.sleep!=null&&e.sleep<6),e=>e.back),s2=avg(a.filter(e=>e.sleep>=6),e=>e.back);if(s1!=null&&s2!=null&&s1-s2>=1)out.push(['var(--sleep)',`Back pain is higher after short sleep: <b>${s1.toFixed(1)}</b> vs <b>${s2.toFixed(1)}</b>.`]);
  if(a.filter(e=>e.energy!=null&&e.energy<=2).length>=Math.ceil(a.length/2))out.push(['var(--body)','Low energy on many days. A blood test for iron, B12, vitamin D and thyroid can help.'])}
 if(!out.length)out.push(['var(--muted)','Nothing new this week yet. Check in on a few days in a row to see patterns.']);
 $('#pats').innerHTML=out.map(([c,t])=>`<div class="pat"><span class="dot" style="background:${c}"></span><p>${t}</p></div>`).join('');
 const w=a.filter(e=>e.date>=wk0),vg=avg(w,e=>e.veg),wp=w.filter(e=>e.poop),wf=w.filter(e=>Array.isArray(e.ferm)),fr=(k,n)=>n?`${k}/${n}`:'–';
 $('#gutTiles').innerHTML=`<div class="tile"><b>${fr(wp.filter(e=>e.poop==='Normal').length,wp.length)}</b><span>normal toilet</span></div><div class="tile"><b>${fr(wf.filter(e=>e.ferm.length).length,wf.length)}</b><span>fermented food</span></div><div class="tile"><b>${vg==null?'–':vg.toFixed(1)}</b><span>veg a day</span></div>`;
 const ja=LANG==='ja',W=ja?{back:'腰痛 ',acne:'ニキビ ',gl:'杯',sl:'時間睡眠',toilet:'お通じ ',lips:'唇 ',sep:'、',none:'記録なし'}:{back:'back ',acne:'acne ',gl:' glasses',sl:'h sleep',toilet:'toilet ',lips:'lips ',sep:', ',none:'water only'};
 $('#hist').innerHTML=a.slice(-14).reverse().map(e=>`<div><b>${dayLabel(e.date)}</b><br><span class="sub" data-notr>${[e.back!=null&&W.back+e.back,e.acne!=null&&W.acne+e.acne,e.water!=null&&e.water+(!ja&&e.water===1?' glass':W.gl),e.sleep!=null&&e.sleep+W.sl,e.poop&&W.toilet+(ja?T(e.poop):e.poop.toLowerCase()),e.lips&&e.lips!=='Fine'&&W.lips+(ja?T(e.lips):e.lips.toLowerCase())].filter(Boolean).join(W.sep)||W.none}</span>${e.notes?`<br><span class="sub" data-notr>${esc(e.notes)}</span>`:''}</div>`).join('')||'<p class="sub">No days logged yet.</p>'}
$('#copyAll').addEventListener('click',async()=>{const t=sorted().map(e=>`${e.date}: back ${e.back??'-'}/10, acne ${e.acne??'-'}/5 ${(e.areas||[]).join('/')}, water ${e.water??0}, sleep ${e.sleep??'-'}h, toilet ${e.poop||'-'}, bloating ${e.bloat||'-'}, energy ${e.energy??'-'}/5, hair ${e.hair||'-'}, lips ${e.lips||'-'}, teeth ${(e.teeth||[]).join('/')||'-'}${e.period?', period':''}${e.notes?', note: '+e.notes:''}`).join('\n');
 try{await navigator.clipboard.writeText(t||'No data yet');toast('Copied')}catch(x){toast('Copy is not allowed here')}});

/* ---------- charts ---------- */
function chart(svg,a,series,max,ticks){const W=svg.clientWidth,H=svg.clientHeight;if(!W)return;const L=28,R=10,T=10,B=24,iw=W-L-R,ih=H-T-B;
 const pts=series.map(s=>({c:s.c,p:a.map((e,i)=>[i,s.f(e)]).filter(([,v])=>v!=null&&!Number.isNaN(v))}));
 if(a.length<2||!pts.some(s=>s.p.length>=2)){svg.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="#75626C" font-size="14">Your chart appears after 2 days</text>`;return}
 const x=i=>L+i*iw/(a.length-1),y=v=>T+ih-Math.min(v,max)/max*ih;let g='';
 ticks.forEach(v=>g+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#EEDDE4"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="#75626C">${v}</text>`);
 [0,a.length-1].forEach(i=>g+=`<text x="${x(i)}" y="${H-6}" text-anchor="${i?'end':'start'}" font-size="11" fill="#75626C">${a[i].date.slice(5).replace('-','/')}</text>`);
 pts.forEach(s=>{if(!s.p.length)return;g+=`<polyline fill="none" stroke="${s.c}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${s.p.map(([i,v])=>x(i)+','+y(v)).join(' ')}"/>`+s.p.map(([i,v])=>a.length>14&&i<a.length-1?'':`<circle cx="${x(i)}" cy="${y(v)}" r="3.2" fill="${s.c}"/>`).join('')});svg.innerHTML=g}
function drawCharts(){const a=sorted().slice(-30).filter(e=>e.back!=null||e.acne!=null);
 if(view==='insights'){const cc=profile.concerns||[],hb=cc.includes('Back pain')||cc.includes('Body ache'),ha=cc.includes('Acne');
  $('#mainCard').hidden=!hb&&!ha;$('#v-insights').classList.toggle('nochart',!hb&&!ha);$('#keyBack').hidden=!hb;$('#keyAcne').hidden=!ha;$('#mainTitle').textContent=T(hb&&ha?'Back pain and acne':hb?'Back or body pain':'Acne');
  if(hb||ha)chart($('#mainChart'),a,[hb&&{f:e=>e.back,c:'#6E5AB8'},ha&&{f:e=>e.acne==null?null:e.acne*2,c:'#D0668A'}].filter(Boolean),10,[0,5,10])}
 if(view==='skin')chart($('#skChart'),sorted().slice(-30).filter(e=>e.moist!=null||e.oil!=null||e.toil!=null),[{f:e=>e.moist,c:'#2A86AE'},{f:e=>e.oil,c:'#D0668A'},{f:e=>e.toil,c:'#C98A1B'}],80,[0,40,80])}
const ro=new ResizeObserver(()=>drawCharts());['#mainChart','#skChart'].forEach(s=>ro.observe($(s)));

/* ---------- Me ---------- */
const DOC=[['blood','Blood test: vitamin D, calcium, iron (ferritin), B12, thyroid'],['ortho','Back: orthopedic clinic (整形外科) or physiotherapist'],['dr','Ask about the stomach muscle gap after pregnancy (diastasis recti)'],['derm','Skin: dermatologist (皮膚科) for cheek and jaw acne'],['dent','Teeth: dentist (歯科) check-up'],['gutdr','Gut: if toilet problems last weeks, 消化器内科'],['show','Show your history (Progress → Copy for doctor) to each doctor']];
let alarmList=[];
function renderMe(){$('#meName').textContent=(user&&user.displayName)||profile.name||(guest?'Guest':'You');$('#meEmail').textContent=user&&user.email?user.email:guest?'Saved in this browser only':'';
 if(document.activeElement!==$('#pW'))$('#pW').value=profile.weight||'';setPicked('feed',stage());fixNone('feed');setPicked('sex',profile.sex?[profile.sex]:[]);setPicked('ex',profile.ex?[profile.ex]:[]);setPicked('exWhen',[profile.exWhen||'After waking up']);exRow(0);setPicked('diet',profile.diet?[profile.diet]:[]);setPicked('cuisine',[foodMode()]);setPicked('region',[region()]);$('#cuisineRow').hidden=!showFoodMode();setPicked('concerns',profile.concerns);applySex(false);setWake('wake');
 const pl=curPlan();$('#meBadge').hidden=pl==='Free';if(pl!=='Free'){$('#meBadge').textContent=pl;$('#meBadge').style.setProperty('--pc',PLAN_C[pl])}
 const wk=(profile.wake||'6:30').split(':').map(Number),wm=wk[0]*60+wk[1];
 alarmList=dayPlan().map(x=>[hmr(x.m,x.e),x.t]);
 $('#alarms').innerHTML=alarmList.map(([a,b])=>`<div><b>${a}</b><span>${b}</span></div>`).join('');
 $('#doc').innerHTML=DOC.filter(([k])=>k!=='dr'||newMom()).map(([k,t])=>`<label><input type="checkbox" data-k="${k}" ${checks[k]?'checked':''}><span>${esc(loc(t))}</span></label>`).join('');
 $('#toAdmin').hidden=!isAdmin();$('#logout').textContent=guest&&!user?'Log in or sign up':'Log out'}
$('#pSave').addEventListener('click',async()=>{const w=num($('#pW').value);const sx=picked('sex')[0]||profile.sex||null;profile={...profile,sex:sx,weight:w||null,stage:(sx==='Man'||sx==='Prefer not to say')?[]:picked('feed').filter(x=>x!=='None of these'),feed:sx==='Woman'&&picked('feed').includes('Breastfeeding'),diet:picked('diet')[0]||profile.diet||null,food:picked('cuisine')[0]||foodMode(),region:picked('region')[0]||region(),concerns:picked('concerns').filter(c=>sx!=='Man'||c!=='Periods'),wake:wakeVal('wake'),ex:picked('ex')[0]||null,exWhen:picked('exWhen')[0]||'After waking up',lang:LANG};localSave();renderAll();toast('Saved');await put('profile',profile)});

$('#sex').addEventListener('change',()=>applySex(false));$('#obSex').addEventListener('change',()=>applySex(true,true));
$('#region').addEventListener('change',()=>{$('#cuisineRow').hidden=false});
$('#obRegion').addEventListener('change',()=>{$('#obCuisineRow').hidden=false});
/* ---------- onboarding (first time only) ---------- */
let obShown=false;
function maybeOnboard(){maybeWelcome();if(obShown||profile.onboarded||$('#app').hidden||view==='privacy'||view==='about')return;obShown=true;
 setPicked('obDiet',profile.diet?[profile.diet]:[]);setPicked('obSex',profile.sex?[profile.sex]:[]);setPicked('obCuisine',profile.food?[profile.food]:[]);setPicked('obRegion',[region()]);$('#obCuisineRow').hidden=!showFoodMode();setPicked('obConcerns',profile.concerns||[]);applySex(true);setWake('obWake');setPicked('obFeed',stage());fixNone('obFeed');
 chrome(false);go('onboard')}
$('#obStart').addEventListener('click',async()=>{const er=$('#obErr');er.textContent='';
 if(!picked('obDiet')[0]){er.textContent='Please choose what you eat.';return}
 if(!$('#obCuisineRow').hidden&&!picked('obCuisine')[0]){er.textContent=T('Please choose which food you want to see.');return}
 if(!$('#obAgree').checked){er.textContent='Please tick the box to continue.';return}
 const osx=picked('obSex')[0]||null;profile={...profile,sex:osx,diet:picked('obDiet')[0],region:picked('obRegion')[0]||region(),food:picked('obCuisine')[0]||foodMode(),concerns:picked('obConcerns'),wake:wakeVal('obWake'),ex:picked('obEx')[0]||null,exWhen:picked('obExWhen')[0]||'After waking up',stage:picked('obFeed').filter(x=>x!=='None of these'),feed:picked('obFeed').includes('Breastfeeding'),lang:LANG,onboarded:true,agreed:today()};
 if(osx==='Man'){profile.concerns=profile.concerns.filter(c=>c!=='Periods');profile.feed=null;profile.stage=[]}if(osx==='Prefer not to say'){profile.feed=null;profile.stage=[]}
 localSave();chrome(true);renderAll();go('today');setTimeout(openWelcome,450);await put('profile',profile)});

/* ---------- plans ---------- */
const PLAN_C={Free:'#75626C',Gold:'#B07A12',Platinum:'#5B6B7D',Diamond:'#2A86AE'};
const PLANS=[['Free','Free forever',['Daily check-in, water and sleep','Basic skin, hair, lips and back tips','Healthy home dishes for your food','Gentle stretches for back care']],
 ['Gold','₹99 / ¥480 a month',['Everything in Free','Full care routines','Weekly diet chart: Indian veg or non-veg + Japanese','Full yoga and stretch library','Monthly PDF report in English or Japanese']],
 ['Platinum','₹299 / ¥1,480 a month',['Everything in Gold','Personal 4-week plans from your logs']],
 ['Diamond','₹999 / ¥4,800 a month',['Everything in Platinum','Chat with a yoga teacher or nutritionist']]];
let myPlan=null;
const curPlan=()=>myPlan&&myPlan.plan&&(!myPlan.until||myPlan.until>=today())?myPlan.plan:'Free';
function renderPlans(){const cur=curPlan();
 $('#planCards').innerHTML=PLANS.map(([n,price,feats])=>`<div class="plan${n===cur?' cur':''}" style="--pc:${PLAN_C[n]}">${n===cur?'<span class="tag">Current plan</span>':''}<div class="pname"><i></i>${n}</div><div class="price">${loc(price)}</div><ul>${feats.map(f=>`<li>${loc(f)}</li>`).join('')}</ul>${n==='Free'||n===cur?'':(profile.waitlist||[]).includes(n)?`<button class="btn soft" type="button" data-notify="${n}">${T('On the list ✓')}</button>`:`<button class="btn" type="button" data-notify="${n}">${T('Notify me when it launches')}</button>`}${n===cur&&myPlan&&myPlan.until?`<p class="sub">until ${myPlan.until}</p>`:''}</div>`).join('');
 $('#memberId').textContent=uid||'–'}
/* waitlist: one email when a paid plan launches. Saved to waitlist/<uid> */
const okEmail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
function openNotify(plan){const on=profile.waitlist||[],em=profile.wlEmail||(user&&user.email)||'';
 openSheet(`<h2 id="sheetTitle">${T('Get one email when it launches')}</h2><p class="sub">${T('Paid plans are not open yet. Join the list and we will email you once when they start.')}</p>
 <p class="q">${T('Which plan interests you?')}</p><div class="chips" id="wlPlans" style="--c:var(--berry)"></div>
 <label class="field" style="margin-top:14px">${T('Email')}<input type="email" id="wlEmail" autocomplete="email" inputmode="email" value="${esc(em)}"></label>
 <label class="agree"><input type="checkbox" id="wlOk"><span>${T('Email me about this plan. I can leave the list any time.')}</span></label>
 <p class="err" id="wlErr" role="alert"></p>
 <button class="btn" type="button" id="wlSave">${T('Join the list')}</button>
 ${on.length?`<div class="center"><button class="link" type="button" id="wlLeave">${T('Leave the list')}</button></div>`:''}
 <p class="note center" style="margin-top:12px">${T('No payment now. We only use your email for this.')}</p>`,()=>{
  chips('wlPlans',['Gold','Platinum','Diamond'],2);['#wlOk','#wlEmail','#wlPlans'].forEach(q=>$(q).addEventListener(q==='#wlEmail'?'input':'change',()=>{$('#wlErr').textContent=''}));setPicked('wlPlans',[plan]);
  $('#wlSave').addEventListener('click',async()=>{const er=$('#wlErr'),e=$('#wlEmail').value.trim(),pl=picked('wlPlans');er.textContent='';
   if(!pl.length){er.textContent=T('Choose at least one plan.');return}
   if(!okEmail(e)){er.textContent=T('Please enter a valid email.');return}
   if(!$('#wlOk').checked){er.textContent=T('Please tick the box to join.');return}
   if(!db||!uid){er.textContent=T('Please connect to the internet and log in, then try again.');return}
   $('#wlSave').disabled=true;
   try{await db.collection('waitlist').doc(uid).set({email:e,plans:pl,lang:LANG,region:region(),joined:profile.wlJoined||today(),updated:today()})}
   catch(x){$('#wlSave').disabled=false;er.textContent=T('Could not save. Please try again.');return}
   profile={...profile,waitlist:pl,wlEmail:e,wlJoined:profile.wlJoined||today()};localSave();put('profile',profile);closeSheet();renderPlans();toast('You are on the list');burst($('#planCards'))});
  const lv=$('#wlLeave');lv&&lv.addEventListener('click',async()=>{try{if(db&&uid)await db.collection('waitlist').doc(uid).delete()}catch(x){}
   profile={...profile,waitlist:[]};localSave();put('profile',profile);closeSheet();renderPlans();toast('Removed from the list')})})}
$('#planCards').addEventListener('click',e=>{const b=e.target.closest('[data-notify]');if(b)openNotify(b.dataset.notify)});
async function loadMyPlan(){if(!db||!uid)return;try{const d=await db.collection('plans').doc(uid).get();myPlan=d.exists?d.data():null}catch(e){myPlan=null}renderMe();renderPlans()}
$('#toPlans').addEventListener('click',()=>{backTo='me';go('plans')});
$('#copyId').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(uid||'');toast('Copied')}catch(x){toast('Copy is not allowed here')}});

/* ---------- language switch ---------- */
function setLang(l){if(l===LANG)return;LANG=l;try{localStorage.setItem('bc-lang',l)}catch(e){}trAll();renderAll();try{showWake('obWake',toMin(wakeVal('obWake')))}catch(e){}if(view==='log')fillLog();if(view==='admin')loadAdmin();
 if(uid&&profile.onboarded){profile={...profile,lang:l};localSave();put('profile',profile)}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-lang]');if(b)setLang(b.dataset.lang)});
$('#doc').addEventListener('change',e=>{const k=e.target.dataset.k;checks[k]=e.target.checked;localSave();put('checklist',{...checks})});
$('#copyAl').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(alarmList.map(([a,b])=>a+'  '+b).join('\n'));toast('Copied')}catch(x){toast('Copy is not allowed here')}});

function renderAll(){fixConcerns();renderGuestBar();renderToday();renderCheckin();renderPlate();renderSkin();renderInsights();renderStreak();renderMe();renderPlans();renderCare();if(view==='food')renderFood();drawCharts()}

/* ---------- accounts ---------- */
let mode='login';
const aerr=t=>$('#aErr').textContent=t;
const nice=e=>({'auth/invalid-email':'That email does not look right.','auth/weak-password':'Password needs 6 or more characters.','auth/email-already-in-use':'This email already has an account. Switch to Log in.','auth/invalid-credential':'Email or password is wrong.','auth/wrong-password':'Email or password is wrong.','auth/user-not-found':'No account with this email. Switch to Sign up.','auth/popup-blocked':'The Google window was blocked. Allow pop-ups, or use email.','auth/popup-closed-by-user':'Google login was closed before it finished. Tap the button again and choose your account.','auth/cancelled-popup-request':'','auth/unauthorized-domain':'This website is not allowed in Firebase yet.','auth/too-many-requests':'Too many tries. Wait a few minutes.','auth/network-request-failed':'No internet connection.','auth/requires-recent-login':'For safety, log out, log in again, then delete.'}[e&&e.code]??'Something went wrong. Try again.');
function setMode(m){mode=m;const up=m==='signup';aerr('');$('#mLogin').setAttribute('aria-pressed',!up);$('#mSignup').setAttribute('aria-pressed',up);
 $('#nameRow').hidden=!up;$('#pass2Row').hidden=!up;$('#resetRow').hidden=up;$('#aSubmit').textContent=up?'Create account':'Log in';$('#aPass').autocomplete=up?'new-password':'current-password';
 $('#gText').textContent=up?'Sign up with Google':'Continue with Google';$('#aTitle').textContent=up?'Start your daily body check':'Your body, one gentle check a day';
 $('#aSub').textContent=up?'Free and private. Takes one minute a day.':'Water, skin, gut and sleep in one place, with a plan for today.'}
$('#mLogin').addEventListener('click',()=>setMode('login'));$('#mSignup').addEventListener('click',()=>setMode('signup'));
$('#aForm').addEventListener('submit',async e=>{e.preventDefault();aerr('');if(!auth)return aerr('Login is not available right now.');
 const em=$('#aEmail').value.trim(),pw=$('#aPass').value;
 if(mode==='signup'&&!$('#aName').value.trim()){$('#aName').focus();return aerr('Please type your name.')}
 if(!em){$('#aEmail').focus();return aerr('Please type your email.')}
 if(!/^\S+@\S+\.\S+$/.test(em)){$('#aEmail').focus();return aerr('That email does not look right.')}
 if(!pw){$('#aPass').focus();return aerr('Please type your password.')}
 if(mode==='signup'){if(pw.length<6)return aerr('Password needs 6 or more characters.');if(pw!==$('#aPass2').value)return aerr('The two passwords are not the same.')}
 const b=$('#aSubmit');b.disabled=true;b.textContent=mode==='signup'?'Creating account…':'Logging in…';
 try{if(mode==='signup'){const r=await auth.createUserWithEmailAndPassword(em,pw);try{await r.user.updateProfile({displayName:$('#aName').value.trim()});r.user.sendEmailVerification().catch(()=>{})}catch(x){}renderAll()}
  else await auth.signInWithEmailAndPassword(em,pw)}catch(err){aerr(nice(err))}
 b.disabled=false;b.textContent=mode==='signup'?'Create account':'Log in'});
/* Google login: in-app browsers (Instagram, LINE, Facebook) block Google sign-in, so ask people to open the page in Safari/Chrome.
   If a popup is blocked, fall back to a full-page redirect. */
let gBusy=false;
$('#gLogin').addEventListener('click',async()=>{if(gBusy)return;aerr('');if(!auth)return aerr('Login is not available right now.');
 const b=$('#gLogin'),lbl=b.querySelector('span');gBusy=true;b.disabled=true;const old=lbl?lbl.textContent:'';if(lbl)lbl.textContent=T('Opening Google…');
 const prov=new firebase.auth.GoogleAuthProvider();prov.setCustomParameters({prompt:'select_account'});
 try{await auth.signInWithPopup(prov)}catch(e){
  if(e&&(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment')){try{await auth.signInWithRedirect(prov);return}catch(x){aerr(nice(x))}}
  else aerr(nice(e))}
 finally{gBusy=false;b.disabled=false;if(lbl)lbl.textContent=old}});
$('#aReset').addEventListener('click',()=>{const m=$('#aEmail').value.trim();if(!m){$('#aEmail').focus();return aerr('Type your email first, then tap Forgot password.')}
 auth&&auth.sendPasswordResetEmail(m).then(()=>{aerr('');toast('Reset link sent to your email')}).catch(e=>aerr(nice(e)))});

function clearLocal(){try{['bc-entries','bc-checks','bc-photos','bc-profile','bc-products','bc-guest'].forEach(k=>localStorage.removeItem(k))}catch(e){}entries={};checks={};photos={};profile={};products={}}
$('#logout').addEventListener('click',async()=>{if(guest&&!user){guest=false;try{localStorage.removeItem('bc-guest')}catch(e){}if(auth&&auth.currentUser)await auth.signOut().catch(()=>{});setMode('login');screen('auth');return}
 if(auth)await auth.signOut().catch(()=>{});clearLocal();setMode('login');$('#aPass').value='';screen('auth')});
$('#delAcc').addEventListener('click',async()=>{const b=$('#delAcc'),m=$('#delMsg');if(!b.dataset.armed){b.dataset.armed='1';b.textContent='Tap again to delete everything';m.textContent='This cannot be undone.';return}
 const cu=auth&&auth.currentUser,sr=cu&&!cu.isAnonymous&&db?db.collection('stats').doc(cu.uid):null;
 try{const c=store();if(c){const all=await c.get();for(const d of all.docs)await d.ref.delete()}if(db&&cu)await db.collection('waitlist').doc(cu.uid).delete().catch(()=>{});if(sr)await sr.set({deleted:today()},{merge:true}).catch(()=>{});
  if(cu&&!cu.isAnonymous)await cu.delete().catch(async e=>{if(sr)await sr.set({deleted:null},{merge:true}).catch(()=>{});throw e});
  clearLocal();guest=false;user=null;toast('Your data has been deleted');setMode('login');screen('auth')}catch(e){m.textContent=nice(e)}
 delete b.dataset.armed;b.textContent='Delete my account and data'});

/* ---------- sync & stats ---------- */
function startSync(){if(unsub)unsub();first=false;loadMyPlan();
 unsub=store().onSnapshot(s=>{const next={},ph={},pr={};let ck=null,np=null;
  s.docs.forEach(d=>{const v=d.data();if(d.id==='checklist')ck=v;else if(d.id==='profile')np=v;else if(d.id.startsWith('prod-'))pr[d.id]={...v};else if(d.id.startsWith('e-'))next[d.id.slice(2)]={...v};else if(d.id.startsWith('p-')&&v.img)ph[d.id.slice(2)]=v.img});
  if(s.empty&&!s.metadata.fromCache&&!first){first=true;const c=store();Object.values(entries).forEach(r=>c.doc('e-'+r.date).set(r).catch(()=>{}));Object.entries(photos).forEach(([d,img])=>c.doc('p-'+d).set({date:d,img}).catch(()=>{}));
   Object.values(products).forEach(p=>c.doc(p.id).set(p).catch(()=>{}));if(Object.keys(profile).length)c.doc('profile').set(profile).catch(()=>{});if(Object.keys(checks).length)c.doc('checklist').set({...checks}).catch(()=>{});maybeOnboard();return}
  first=true;entries=next;photos=ph;products=pr;profile=np?{...np}:profile;checks=ck?{...ck}:{};localSave();renderAll();if(view==='log')fillLog();maybeOnboard()},
  ()=>toast('Could not reach your account. Saving on this device.'))}
async function track(u){try{const t=today();let last=null;try{last=localStorage.getItem('bc-seen-'+u.uid)}catch(e){}if(last===t)return;
 const r=db.collection('stats').doc(u.uid),g=await r.get(),v={lastActive:t,days:firebase.firestore.FieldValue.arrayUnion(t),anon:!!u.isAnonymous};if(!g.exists)v.created=t;await r.set(v,{merge:true});try{localStorage.setItem('bc-seen-'+u.uid,t)}catch(e){}}catch(e){}}
const isAdmin=()=>!!(user&&user.uid===ADMIN_UID);
const dayN=n=>shift(today(),-n);
async function loadAdmin(){if(!isAdmin()){go('me');return}$('#aWhen').textContent='Loading…';
 try{const snap=await db.collection('stats').get(),all=snap.docs.map(d=>d.data()),t=today(),d7=dayN(6),acc=all.filter(x=>!x.anon),live=acc.filter(x=>!x.deleted),guests=all.filter(x=>x.anon),on=all.filter(x=>!x.deleted);
  /* who came back: everyone who started before today, how many opened the app on another day */
  const started=on.filter(x=>x.created&&x.created<t),back=started.filter(x=>(x.days||[]).length>=2),rate=started.length?Math.round(back.length/started.length*100):null,
   backAcc=back.filter(x=>!x.anon).length,backG=back.length-backAcc;
  const T=[[live.length,'accounts'],[guests.length,'guests'],[on.filter(x=>x.lastActive===t).length,'active today'],[on.filter(x=>(x.days||[]).some(y=>y>=d7)).length,'active 7 days'],[acc.filter(x=>x.created>=d7).length,'new 7 days'],[acc.filter(x=>x.deleted).length,'deleted'],
   [on.filter(x=>(x.days||[]).length>=2).length,'came back (2+ days)'],[on.filter(x=>(x.days||[]).length>=5).length,'regulars (5+ days)'],[rate==null?'–':rate+'%','return rate']];
  $('#aStats').innerHTML=T.map(([n,l])=>`<div class="tile"><b>${n}</b><span>${l}</span></div>`).join('');
  $('#aNote').textContent=started.length?`Of ${started.length} people who started before today, ${back.length} came back on another day (${backAcc} with an account, ${backG} ${backG===1?'guest':'guests'}).`:'No one has started before today yet. Check again tomorrow.';
  const ser=[];for(let i=29;i>=0;i--){const d=dayN(i);ser.push({date:d,a:all.filter(x=>(x.days||[]).includes(d)).length,n:acc.filter(x=>x.created===d).length})}
  const mx=Math.max(5,Math.ceil(Math.max(...ser.map(x=>Math.max(x.a,x.n)))/5)*5);chart($('#aChart'),ser,[{f:x=>x.a,c:'#2A86AE'},{f:x=>x.n,c:'#A23D63'}],mx,[0,mx/2,mx]);
  $('#aWhen').textContent='updated '+new Date().toLocaleTimeString(LOC(), {hour:'2-digit',minute:'2-digit'})}catch(e){$('#aWhen').textContent='Could not load. Check the database rules.'}loadPlanList();loadWaitlist()}
$('#toAdmin').addEventListener('click',()=>go('admin'));
let wlRows=[];
async function loadWaitlist(){const el=$('#wlList');try{const s=await db.collection('waitlist').get();wlRows=s.docs.map(d=>d.data()).filter(r=>r.email&&(r.plans||[]).length).sort((a,b)=>(b.joined||'').localeCompare(a.joined||''));
 const c=p=>wlRows.filter(r=>r.plans.includes(p)).length;
 $('#wlStats').innerHTML=[[wlRows.length,'people'],[c('Gold'),'Gold'],[c('Platinum'),'Platinum'],[c('Diamond'),'Diamond']].map(([n,l])=>`<div class="tile"><b>${n}</b><span>${l}</span></div>`).join('');
 el.innerHTML=wlRows.length?wlRows.map(r=>`<div><b data-notr>${esc(r.email)}</b><span>${esc(r.plans.join(', '))} · ${esc(r.region||'')} · ${esc(r.joined||'')}</span></div>`).join(''):'<p class="sub">No one yet.</p>'}
 catch(e){el.innerHTML='<p class="sub">Could not load. Add the waitlist rule in Firebase.</p>'}}
$('#wlCopy').addEventListener('click',async()=>{if(!wlRows.length){toast('No emails yet');return}try{await navigator.clipboard.writeText(wlRows.map(r=>r.email).join(', '));toast('Emails copied')}catch(e){toast('Could not copy')}});
async function loadPlanList(){const el=$('#gpList');try{const s=await db.collection('plans').get(),rows=s.docs.map(d=>({id:d.id,...d.data()})).filter(r=>r.plan&&r.plan!=='Free');
  el.innerHTML=rows.length?rows.map(r=>`<div class="spread"><span><b>${esc(r.plan)}</b><br><span class="sub" data-notr>${esc(r.id.slice(0,10))}…${r.until?' · '+esc(r.until):''}</span></span><button class="link" type="button" data-fill="${esc(r.id)}">Edit</button></div>`).join(''):'<p class="sub">No paid members yet.</p>'}
 catch(e){el.innerHTML='<p class="sub">Could not save. Add the plans rule in Firebase first.</p>'}}
$('#gpList').addEventListener('click',e=>{const b=e.target.closest('[data-fill]');if(b){$('#gpId').value=b.dataset.fill;$('#gpId').scrollIntoView({block:'center'})}});
$('#gpSave').addEventListener('click',async()=>{const er=$('#gpErr'),id=$('#gpId').value.trim(),pl=picked('gpPlan')[0];er.textContent='';
 if(!id){$('#gpId').focus();er.textContent='Paste the member ID';return}if(!pl)return;
 try{await db.collection('plans').doc(id).set({plan:pl,until:$('#gpUntil').value||null,set:today()});toast('Plan saved');$('#gpId').value='';$('#gpUntil').value='';setPicked('gpPlan',['Gold']);loadPlanList();if(id===uid)loadMyPlan()}
 catch(e){er.textContent='Could not save. Add the plans rule in Firebase first.'}});


/* ---------- v5: food, care, check-in, progress ---------- */
const DATA=window.BC_DATA||{dishes:[],care:[],photos:[]};
const OUTBUY={'natto-rice':'Japanese or Asian food store','hiyayakko':'Supermarket (silken tofu)','onigiri':'Easy to make at home','mushidori-salad':'Make at home with chicken breast','yogurt-bowl':'Any supermarket','yaki-imo':'Bake a sweet potato at home','tamagoyaki':'Easy to make at home'},JP_ONLY=['salad-chicken','fish-almonds'];
function Lx(o){const b=(o&&(o[LANG]||o.en))||{};if(LANG==='ja'||inJP())return b;const r={...b,...(o&&o.out||{})};if(o&&OUTBUY[o.id])r.buy=OUTBUY[o.id];
 for(const k in r){if(typeof r[k]==='string')r[k]=loc(r[k]);else if(Array.isArray(r[k])&&typeof r[k][0]==='string')r[k]=r[k].map(loc)}return r}
const GOODS=[['skin','Skin'],['hair','Hair'],['gut','Gut'],['energy','Energy'],['bones','Bones & teeth']];
const GOODL=Object.fromEntries(GOODS);
const CUI={'Indian':'in','Japanese':'jp','Indian × Japan':'fu'};
const C2G={'Acne':'skin','Dry skin':'skin','Chapped lips':'skin','Hair fall':'hair','Tummy':'gut','Tiredness':'energy','Teeth':'bones','Back pain':'bones','Body ache':'energy','Periods':'energy','Manage weight':'gut'};
/* one food choice: Indian | Japanese | Both. Outside Japan (in English) only Indian food is shown */
const showFoodMode=()=>true;
function foodMode(){if(profile.food)return profile.food;const c=profile.cuisines;if(c&&c.length){const i=c.includes('Indian'),j=c.includes('Japanese');return i&&j?'Both':j?'Japanese':'Indian'}return LANG==='ja'?'Japanese':'Indian'}
function cuisines(){if(!showFoodMode())return['Indian'];const m=foodMode();return m==='Japanese'?['Japanese']:m==='Both'?['Indian','Japanese','Indian × Japan']:['Indian']}
function dietOk(d){const dt=profile.diet;if(dt==='Jain')return d.diet==='veg'&&d.jain;if(dt==='Vegetarian')return d.diet==='veg';if(dt==='Eggetarian')return d.diet!=='non';return true}
function dishList(good){const cs=cuisines().map(c=>CUI[c]),jp=inJP();return DATA.dishes.filter(d=>cs.includes(d.c)&&dietOk(d)&&(jp||!JP_ONLY.includes(d.id))&&(!good||d.good.includes(good)))}
const dishById=id=>DATA.dishes.find(d=>d.id===id);
const hash=s=>{let h=7;for(const c of s)h=(h*31+c.charCodeAt(0))>>>0;return h};
function dishArt(d){const h=hash(d.id),light=/^#(F|E[89A-F])/i.test(d.col),g=['#4E9A3E','#6DB24F','#3E8B3A'][h%3],r=['#C2452D','#E25B45','#B5381F'][h%3];
 const dots=[0,1,2,3,4].map(i=>{const a=(h>>(i*3))%360*Math.PI/180,rr=8+((h>>(i*2))%14);return`<circle cx="${50+Math.cos(a)*rr}" cy="${50+Math.sin(a)*rr}" r="${i%2?2.2:3}" fill="${i%2?r:g}"/>`}).join('');
 const food=d.kind==='plate'?`<circle cx="50" cy="52" r="38" fill="#fff" stroke="#E7DCD2" stroke-width="1.5"/><ellipse cx="50" cy="52" rx="24" ry="18" fill="${d.col}" ${light?'stroke="#E2D6C3" stroke-width="1.5"':''}/>`
  :`<circle cx="50" cy="52" r="36" fill="#fff" stroke="#E7DCD2" stroke-width="1.5"/><circle cx="50" cy="52" r="28" fill="${d.col}" ${light?'stroke="#E2D6C3" stroke-width="1.5"':''}/>`;
 const photo=(DATA.photos||[]).includes(d.id)?`<img src="images/food/${d.id}.jpg" alt="" loading="lazy" onerror="this.remove()">`:'';
 return`<div class="dishart"><svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="#F7EFE6"/><ellipse cx="52" cy="58" rx="40" ry="34" fill="#EADBCB" opacity=".5"/>${food}${dots}<path d="M12 18c6-6 14-4 14 2c-6 2-10 2-14-2z" fill="${g}" opacity=".8"/></svg>${photo}</div>`}
const dietTag=d=>`<span class="tag ${d.diet}">${T(({veg:'Veg',egg:'Egg',non:'Non-veg'})[d.diet])}</span>`;
const goodTags=d=>d.good.map(g=>`<span class="tag">${T(GOODL[g])}</span>`).join('');

/* today's plate: a different dish each day, matched to your concerns, diet and cuisines */
function plateDish(){const want=(profile.concerns||[]).map(c=>C2G[c]).filter(Boolean),A=dishList(),M=A.filter(d=>MEAL.l.includes(d.id)||MEAL.d.includes(d.id)),all=M.length?M:A;if(!all.length)return null;
 const pref=all.filter(d=>d.good.some(g=>want.includes(g))),pool=pref.length?pref:all;return pool[hash(today())%pool.length]}
function renderPlate(){const d=plateDish(),el=$('#plate');if(!d){el.innerHTML='<p class="sub">Choose the food you like in Me to see ideas.</p>';return}
 const t=Lx(d),ate=((entries[today()]||{}).ate||[]).includes(d.id);
 el.innerHTML=`<div class="pl"><button type="button" class="plainbtn" data-dish="${d.id}" aria-label="${esc(t.n)}">${dishArt(d)}</button><div data-notr><h4>${esc(t.n)}</h4><p>${esc(t.d)}</p><div class="tags">${dietTag(d)}${goodTags(d)}</div>
 <div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap"><button class="btn small soft" type="button" data-dish="${d.id}">${T('See dish')}</button><button class="btn small" type="button" data-ate="${d.id}">${ate?T('Eaten today ✓'):T('I ate this')}</button></div></div></div>`}
async function toggleAte(id){const cur=new Set((entries[today()]||{}).ate||[]);const on=!cur.has(id);on?cur.add(id):cur.delete(id);await saveEntry(today(),{ate:[...cur]});if(on){toast('Nice choice! Added to today');burst(document.querySelector(`[data-ate="${id}"]`)||$('#dishGrid'))}}

/* sheet */
function openSheet(html,mount){$('#sheetBody').innerHTML=html;$('#sheetWrap').hidden=false;document.body.style.overflow='hidden';if(mount)mount();const x=$('#sheetWrap .sheetx');x&&x.focus()}
function closeSheet(){$('#sheetBody').classList.remove('welcome');$('#sheetWrap').hidden=true;document.body.style.overflow='';$('#sheetBody').innerHTML=''}
$('#sheetWrap').addEventListener('click',e=>{if(e.target.closest('[data-close]'))closeSheet()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#sheetWrap').hidden)closeSheet()});

function openDish(id){const d=dishById(id);if(!d)return;const t=Lx(d),ate=((entries[today()]||{}).ate||[]).includes(d.id);
 openSheet(`${dishArt(d)}<div data-notr><h2 id="sheetTitle">${esc(t.n)}</h2><div class="tags">${dietTag(d)}${goodTags(d)}</div><p style="margin-top:10px">${esc(t.d)}</p></div>
 <p class="q">${T('Main ingredients')}</p><p class="sub" data-notr>${esc(t.ing)}</p>
 ${portion(d.id)?`<p class="q">${T('How much')}</p><p class="sub" data-notr>${esc(portion(d.id))}</p>`:''}
 ${inJP()&&t.buy?`<p class="q">${T('Where to buy in Japan')}</p><p class="sub" data-notr>${esc(loc(t.buy))}</p>`:''}
 <button class="btn" type="button" data-ate="${d.id}">${ate?T('Eaten today ✓'):T('I ate this today')}</button>
 <p class="note center" style="margin-top:12px">${T('Home food ideas for everyday balance, not a diet or treatment.')}</p>`)}

/* check-in sheet: one tap for how you feel, then only your own concerns */
const FACES=[[1,'😣','Drained'],[2,'🙁','Tired'],[3,'😐','OK'],[4,'🙂','Good'],[5,'😄','Great']];
function facesHtml(sel){return FACES.map(([v,f,l])=>`<button type="button" data-face="${v}" aria-pressed="${sel===v}"><i>${f}</i>${l}</button>`).join('')}
function ciSections(){const c=profile.concerns||[],has=k=>c.includes(k),none=!c.length,S=[];
 if(none||has('Acne')||has('Dry skin'))S.push(['ciAcne','Skin today',[['0','Clear'],['1','A few spots'],['3','Some spots'],['5','Many spots']],1]);
 if(has('Chapped lips'))S.push(['ciLips','Lips today',['Fine','Dry','Cracked','Bleeding'],1]);
 if(has('Hair fall'))S.push(['ciHair','Hair fall',[['Low','Little'],'Normal','High','Very high'],1]);
 if(none||has('Back pain')||has('Body ache'))S.push(['ciBack','Back or body pain',[['0','None'],['2','Mild'],['4','Medium'],['6','Strong'],['8','Severe']],1]);
 if(none||has('Tummy'))S.push(['ciPoop','Toilet',['None','Hard','Normal','Loose'],1],['ciBloat','Bloating',[['No','Not at all'],'A little','A lot'],1]);
 if(has('Teeth'))S.push(['ciTeeth','Teeth',['Fine','Sensitive','Gums bleed','Tooth pain'],0]);
 if(periodOn())S.push(['ciFlow','Period today',[['None','No period'],'Light','Medium','Heavy'],1]);else if(!profile.sex)S.push(['ciPeriod','Period',['On my period'],0]);return S}
function openCheckin(face){const e=entries[today()]||{},S=ciSections();let energy=face??e.energy??null;
 openSheet(`<h2 id="sheetTitle">${T('Check in')}</h2><p class="sub">${T('30 seconds. Skip anything you like.')}</p>
 <p class="q">${T('How do you feel today?')}</p><div class="faces" id="ciFaces">${facesHtml(energy)}</div>
 ${S.map(([id,q])=>`<p class="q">${T(q)}</p><div class="chips" id="${id}" style="--c:var(--body)"></div>`).join('')}
 <p class="q">${T('Note')}</p><textarea id="ciNote" placeholder="New cream, stress, food you noticed…">${esc(e.notes||'')}</textarea>
 <button class="btn" type="button" id="ciSave">${T('Save check-in')}</button>
 <div class="center"><button class="link" type="button" id="ciMore">${T('More details: photo and skin meter')}</button></div>`,()=>{
  S.forEach(([id,,items,single])=>chips(id,items,single));
  setPicked('ciAcne',e.acne!=null?[String(e.acne>=4?5:e.acne>=2?3:e.acne)]:[]);setPicked('ciLips',e.lips?[e.lips]:[]);setPicked('ciHair',e.hair?[e.hair]:[]);
  setPicked('ciBack',e.back!=null?[String(Math.min(8,Math.round(e.back/2)*2))]:[]);setPicked('ciPoop',e.poop?[e.poop]:[]);setPicked('ciBloat',e.bloat?[e.bloat]:[]);setPicked('ciTeeth',e.teeth||[]);setPicked('ciPeriod',e.period?['On my period']:[]);setPicked('ciFlow',e.period?[e.flow||'Medium']:e.flow==='None'?['None']:[]);
  $('#ciFaces').addEventListener('click',ev=>{const b=ev.target.closest('[data-face]');if(!b)return;energy=+b.dataset.face;$('#ciFaces').innerHTML=facesHtml(energy)});
  $('#ciMore').addEventListener('click',()=>{closeSheet();logDate=today();go('log')});
  $('#ciSave').addEventListener('click',async()=>{const first=!(e.energy!=null||e.acne!=null||e.back!=null||e.poop),p={energy,notes:$('#ciNote').value.trim()};
   const one=id=>{if(!$('#'+id))return undefined;const v=picked(id);return v.length?v[0]:undefined};
   const a=one('ciAcne');if(a!==undefined)p.acne=+a;const b=one('ciBack');if(b!==undefined)p.back=+b;
   const l=one('ciLips');if(l!==undefined)p.lips=l;const h=one('ciHair');if(h!==undefined)p.hair=h;const po=one('ciPoop');if(po!==undefined)p.poop=po;const bl=one('ciBloat');if(bl!==undefined)p.bloat=bl;
   if($('#ciTeeth')&&picked('ciTeeth').length)p.teeth=picked('ciTeeth');if($('#ciFlow')){const f=one('ciFlow');if(f!==undefined){p.flow=f;p.period=f!=='None'}}else p.period=picked('ciPeriod').length>0;
   closeSheet();await saveEntry(today(),p);toast('Check-in saved');if(first)setTimeout(()=>burst($('#ring')),250)})})}
function renderCheckin(){const e=entries[today()]||{},done=e.energy!=null||e.acne!=null||e.back!=null||!!e.poop;
 $('#faces').innerHTML=facesHtml(e.energy??null);$('#ciState').textContent=done?'Checked in today ✓ Tap a face to update.':'Tap a face to start. Takes 30 seconds.'}
$('#faces').addEventListener('click',e=>{const b=e.target.closest('[data-face]');if(b)openCheckin(+b.dataset.face)});
$('#fab').addEventListener('click',()=>openCheckin());

/* care */
let careKey='skin';
const last7=()=>{const out=[];for(let i=6;i>=0;i--){const d=shift(today(),-i);out.push({d,e:entries[d]||null})}return out};
function careStatus(k){const w=last7(),E=w.map(x=>x.e).filter(Boolean),n=f=>E.filter(f).length;let text,lvl;
 if(k==='skin'){const a=avg(E,e=>e.acne);text=a==null?'Not tracked yet this week':'Acne this week: '+(a<1.5?'mild':a<3?'medium':'strong')+' ('+a.toFixed(1)+'/5)';lvl=w.map(x=>!x.e||x.e.acne==null?0:x.e.acne<=1?2:x.e.acne<=3?1:0.5)}
 else if(k==='hair'){const c=n(e=>e.hair==='High'||e.hair==='Very high');text=E.some(e=>e.hair)?c+(c===1?' high hair-fall day this week':' high hair-fall days this week'):'Not tracked yet this week';lvl=w.map(x=>!x.e||!x.e.hair?0:/High/.test(x.e.hair)?0.5:2)}
 else if(k==='lips'){const c=n(e=>e.lips&&e.lips!=='Fine');text=E.some(e=>e.lips)?c+(c===1?' dry-lip day this week':' dry-lip days this week'):'Not tracked yet this week';lvl=w.map(x=>!x.e||!x.e.lips?0:x.e.lips==='Fine'?2:x.e.lips==='Dry'?1:0.5)}
 else if(k==='back'){const a=avg(E,e=>e.back);text=a==null?'Not tracked yet this week':'Pain this week: '+a.toFixed(1)+'/10';lvl=w.map(x=>!x.e||x.e.back==null?0:x.e.back<=2?2:x.e.back<=5?1:0.5)}
 else if(k==='gut'){const c=n(e=>e.poop==='Normal');text=E.some(e=>e.poop)?c+'/7 normal toilet days':'Not tracked yet this week';lvl=w.map(x=>!x.e||!x.e.poop?0:x.e.poop==='Normal'?2:1)}
 else if(k==='cycle'){const ci=cycleInfo();text=ci.text;lvl=w.map(x=>x.e&&x.e.period?1:0)}
 else{const a=avg(E,e=>e.sleep);text=a==null?'Not tracked yet this week':'Sleep this week: '+a.toFixed(1)+'h';lvl=w.map(x=>!x.e||x.e.sleep==null?0:x.e.sleep>=7?2:x.e.sleep>=6?1:0.5)}
 return{text,lvl,days:w.map(x=>x.d)}}
function renderCare(){const mine=profile.concerns||[],list=DATA.care.filter(a=>a.k!=='cycle'||periodOn()).sort((a,b)=>(b.concern.some(c=>mine.includes(c))?1:0)-(a.concern.some(c=>mine.includes(c))?1:0));
 $('#careGrid').innerHTML=list.map(a=>{const t=Lx(a),st=careStatus(a.k),m=a.concern.some(c=>mine.includes(c));
  return`<button type="button" class="ctile${m?' mine':''}" data-care="${a.k}" style="--tint:${a.tint};--col:${a.col}"><span class="dot"></span><b data-notr>${esc(t.t)}</b><span class="sub" data-notr>${esc(t.s)}</span><span class="st">${esc(st.text)}</span></button>`}).join('');
 if(view==='caredetail')renderCareDetail()}
/* ---------- v6: period and cycle ---------- */
const dayDiff=(a,b)=>Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5);
let calMonth=null;
function cycleInfo(){const days=Object.keys(entries).filter(d=>entries[d]&&entries[d].period&&d<=today()).sort(),starts=[],runs=[];let prev=null;
 for(const d of days){if(!prev||dayDiff(prev,d)>2){starts.push(d);runs.push(1)}else runs[runs.length-1]=dayDiff(starts[starts.length-1],d)+1;prev=d}
 const gaps=[];for(let i=1;i<starts.length;i++){const g=dayDiff(starts[i-1],starts[i]);if(g>=15&&g<=60)gaps.push(g)}
 const mean=a=>a.reduce((x,y)=>x+y,0)/a.length,cyc=gaps.length?Math.round(mean(gaps.slice(-6))):28,per=runs.length>1?Math.max(2,Math.min(8,Math.round(mean(runs.slice(0,-1).slice(-6))))):5;
 const last=starts[starts.length-1]||null,on=!!(entries[today()]||{}).period;
 if(!last)return{none:true,cyc,per,starts,gaps,runs,pred:new Set(),text:'Tap your period days in the calendar'};
 const dayN=dayDiff(last,today())+1;let next=shift(last,cyc);const late=dayDiff(next,today());
 const pred=new Set(),base=late>0?today():next;for(let c=0;c<3;c++)for(let i=0;i<per;i++){const d=shift(base,c*cyc+i);if(d>today()||(d===today()&&!on))pred.add(d)}
 let text;if(on)text='Period day '+dayN;else if(late>0)text='Period is '+late+(late===1?' day late':' days late');else{const n=-late;text=n===0?'Period may start today':'Day '+dayN+' of your cycle · next period in about '+n+(n===1?' day':' days')}
 return{cyc,per,starts,gaps,runs,last,dayN,next,late,on,pred,text,irregular:gaps.some(g=>g<21||g>35),long:runs.some(r=>r>7)}}
function calHtml(ci){const t=today(),m=calMonth||t.slice(0,7),[y,mo]=m.split('-').map(Number),first=new Date(y,mo-1,1),n=new Date(y,mo,0).getDate(),lead=first.getDay();
 const wk=[...Array(7)].map((_,i)=>new Date(2024,8,1+i).toLocaleDateString(LOC(),{weekday:'narrow'}));
 let cells=wk.map(w=>`<span class="wd">${w}</span>`).join('')+'<span></span>'.repeat(lead);
 for(let d=1;d<=n;d++){const ds=`${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`,on=!!(entries[ds]||{}).period,fut=ds>t;
  cells+=`<button type="button" class="cd${on?' on':''}${ci.pred.has(ds)?' pred':''}${ds===t?' today':''}" data-cal="${ds}" ${fut?'disabled':''} aria-pressed="${on}" aria-label="${new Date(ds+'T12:00:00').toLocaleDateString(LOC(),{day:'numeric',month:'long'})}">${d}</button>`}
 const label=first.toLocaleDateString(LOC(),{month:'long',year:'numeric'});
 return`<div class="calhead"><button type="button" class="calnav" data-calnav="-1" aria-label="Previous month">‹</button><b data-notr>${label}</b><button type="button" class="calnav" data-calnav="1" aria-label="Next month" ${m>=t.slice(0,7)?'disabled':''}>›</button></div><div class="cal" data-notr>${cells}</div>
 <div class="calkey"><span><i class="k on"></i>${T('Period')}</span><span><i class="k pred"></i>${T('Expected')}</span><span><i class="k today"></i>${T('Today')}</span></div>`}
function cycleHtml(){const ci=cycleInfo(),fmt=d=>new Date(d+'T12:00:00').toLocaleDateString(LOC(),{day:'numeric',month:'short'});
 const stats=ci.none?`<p class="sub" style="margin-top:12px">${T('Tap each day of your last period. After two periods the app learns your cycle.')}</p>`:
  `<div class="cystats"><div><b>${ci.cyc}</b><span>${T('days, average cycle')}</span></div><div><b>${ci.per}</b><span>${T('days, average period')}</span></div><div><b data-notr>${fmt(ci.late>0?today():ci.next)}</b><span>${T('next period (estimate)')}</span></div></div>`;
 const warn=(ci.gaps.length>=2&&ci.irregular)||ci.long?`<p class="warn">${T(ci.long?'One of your logged periods lasted more than 7 days. It is worth asking a doctor.':'Some of your cycles were shorter than 21 or longer than 35 days. It is worth asking a doctor.')}</p>`:'';
 return`<div class="card cyclecard"><div class="head"><h3>${T('Period calendar')}</h3><button class="link" type="button" data-calnav="0">${T('This month')}</button></div>${calHtml(ci)}${stats}${warn}</div>
 <div class="card"><div class="head"><h3>${T('Today')}</h3></div><p class="q" style="margin-top:0">${T('Flow')}</p><div class="chips" id="cyFlow" style="--c:#B83A6B"></div><p class="q">${T('Cramps')}</p><div class="chips" id="cyCramps" style="--c:#B83A6B"></div>
 <p class="note" style="margin-top:12px">${T('Dates are estimates from what you log. Do not use them for birth control.')}</p></div>`}
function mountCycle(){if(!$('#cyFlow'))return;const e=entries[today()]||{};chips('cyFlow',[['None','No period'],'Light','Medium','Heavy'],1);chips('cyCramps',['None','Mild','Strong','Severe'],1);
 setPicked('cyFlow',e.period?[e.flow||'Medium']:e.flow==='None'?['None']:[]);setPicked('cyCramps',e.cramps?[e.cramps]:[]);
 $('#cyFlow').addEventListener('change',()=>{const f=picked('cyFlow')[0];saveEntry(today(),f?{flow:f,period:f!=='None'}:{flow:null,period:false})});
 $('#cyCramps').addEventListener('change',()=>saveEntry(today(),{cramps:picked('cyCramps')[0]||null}))}
$('#careDetail').addEventListener('click',async e=>{const c=e.target.closest('[data-cal]');if(c&&!c.disabled){const d=c.dataset.cal,on=!(entries[d]||{}).period;await saveEntry(d,on?{period:true}:{period:false,flow:null});return}
 const nv=e.target.closest('[data-calnav]');if(nv){const k=+nv.dataset.calnav,t=today().slice(0,7);if(!k)calMonth=t;else{const [y,m]=(calMonth||t).split('-').map(Number),d=new Date(y,m-1+k,1);calMonth=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;if(calMonth>t)calMonth=t}renderCareDetail()}});
function renderCareDetail(){const a=DATA.care.find(x=>x.k===careKey);if(!a)return;let t=Lx(a),en=a.en,st=careStatus(a.k),done=new Set(((entries[today()]||{}).care||{})[a.k]||[]);
 const wd=st.days.map((d,i)=>`<div><i class="${st.lvl[i]>=2?'ok':st.lvl[i]>=1?'mid':''}"></i>${new Date(d+'T12:00:00').toLocaleDateString(LOC(),{weekday:'narrow'})}</div>`).join('');
 const foods=dishList(a.good).slice(0,8),src=(en.src||[]);
 if(['Vegetarian','Jain'].includes(profile.diet)&&t.routine)t={...t,routine:t.routine.map(r=>r.replace(/, eggs\b|\beggs, /g,'').replace(/、卵|卵、/g,''))};
 $('#careDetail').innerHTML=`<div class="chero" style="--tint:${a.tint};--col:${a.col}"><h2 data-notr>${esc(t.t)}</h2><p class="sub" data-notr>${esc(t.s)}</p><p class="st">${esc(st.text)}</p>${a.k==='cycle'?'':`<div class="week" style="--col:${a.col}">${wd}</div>`}</div>
 ${a.k==='cycle'?cycleHtml():''}
 ${t.emergency?`<div class="emer"><h3>${T('Get urgent help now if you have back pain and:')}</h3><ul data-notr>${t.emergency.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p>${T(inJP()?'In Japan call 119, or #7119 for advice where available.':region()==='india'?'Call 112 (emergency number in India).':'Call your local emergency number.')}</p></div>`:''}
 <div class="card"><div class="head"><h3>${T("Today's routine")}</h3><span class="sub">${done.size}/${t.routine.length}</span></div><div class="check" id="crList" data-notr>${t.routine.map((r,i)=>`<label><input type="checkbox" data-i="${i}" ${done.has(i)?'checked':''}><span>${esc(r)}</span></label>`).join('')}</div></div>
 ${t.stretch?`<div class="card learn"><div class="head"><h3>${T('Gentle stretches')}</h3></div><ul data-notr>${t.stretch.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p class="sub" style="margin-top:8px">${T('Stop if pain gets worse. Ask a physiotherapist for exercises made for you.')}</p></div>`:''}
 ${foods.length?`<div class="card"><div class="head"><h3>${T('Foods that help')}</h3><button class="link" type="button" data-tab="food">${T('All dishes ›')}</button></div><div class="minidish">${foods.map(d=>`<button type="button" data-dish="${d.id}">${dishArt(d)}<span data-notr>${esc(Lx(d).n)}</span></button>`).join('')}</div></div>`:''}
 <div class="card learn"><div class="head"><h3>${T('1-minute read')}</h3></div><p data-notr style="font-size:14.5px">${esc(t.learn)}</p></div>
 <div class="doc"><h3>${T('See a doctor if')}</h3><ul data-notr>${t.doctor.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p class="sub" style="margin-top:8px;color:#8A2540" data-notr>${esc(T('Where to go:'))} ${esc(loc(t.where))}</p>${src.length?`<div class="srcs">${T('Sources:')} ${src.map(([l,u])=>`<a href="${u}" target="_blank" rel="noopener">${esc(l)}</a>`).join('')}</div>`:''}</div>
 ${a.k==='skin'?`<button class="card linkcard" type="button" data-tab="skin"><span><b>${T('Skin type, photos and products')}</b></span><span class="chev">›</span></button>`:''}
 <p class="note center">${T('General wellness tips, not medical advice.')}</p>`;mountCycle()}
$('#careGrid').addEventListener('click',e=>{const b=e.target.closest('[data-care]');if(!b)return;careKey=b.dataset.care;go('caredetail')});
$('#careDetail').addEventListener('change',async e=>{const i=+e.target.dataset.i;if(Number.isNaN(i))return;const c={...((entries[today()]||{}).care||{})},s=new Set(c[careKey]||[]);e.target.checked?s.add(i):s.delete(i);c[careKey]=[...s].sort();
 const a=DATA.care.find(x=>x.k===careKey),n=Lx(a).routine.length;await saveEntry(today(),{care:c});if(e.target.checked&&s.size>=n)burst($('#careDetail .chero'))});

/* food */
let foodGood='all';
/* ---------- v9: today's meals (breakfast, lunch, dinner) from the healthy dish list ---------- */
const MEAL={b:['poha','besan-chilla','idli-sambar','ragi-dosa','sprouts-chaat','egg-bhurji','anda-palak','miso-soup','natto-rice','onigiri','tamagoyaki','chawanmushi',
  'overnight-oats','veg-upma','dalia','moong-cheela','ragi-malt','sattu-drink','banana-shake','masala-oats','veg-omelette','chicken-sandwich','avocado-toast','green-smoothie','yogurt-bowl','natto-toast','salmon-teishoku','indo-jp-bowl'],
 l:['moong-dal','palak-paneer','rajma','chana-masala','khichdi','mixed-sabzi','egg-curry','fish-curry','chicken-stew','chicken-tikka','tawa-fish','keema-matar','curd-rice','yakizakana','saba-misoni','mushidori-salad','onigiri','natto-rice','tofu-dal','komatsuna-saag','yogurt-kadhi','okra-sabzi','kabocha-sabzi','tofu-steak','chicken-teriyaki','lauki-chana-dal','paneer-onigiri','miso-dal'],
 s:['roasted-makhana','roasted-chana','fruit-chaat','masala-chaas','egg-chaat','chicken-shorba','sprouts-chaat','edamame','yogurt-bowl','salad-chicken','yaki-imo','fish-almonds','raita','ragi-malt','banana-shake','green-smoothie','matcha-chai','paneer-onigiri'],
 d:['moong-dal','khichdi','mixed-sabzi','palak-paneer','chicken-shorba','tawa-fish','chicken-stew','yasai-nabe','tori-nabe','yakizakana','natto-rice','onigiri','tofu-dal','komatsuna-saag','kabocha-sabzi','tofu-steak','chicken-teriyaki','lauki-chana-dal','egg-curry','fish-curry','miso-dal']};
/* how much to eat: simple home measures */
const POR=[[['indo-jp-bowl'],'1 bowl: about ¾ cup rice with tofu and veggies','1杯（ご飯約¾カップ＋豆腐・野菜）'],[['paneer-onigiri'],'2 onigiri with a small salad','おにぎり2個＋小さなサラダ'],[['matcha-chai'],'1 cup, best before 4 pm','1杯（16時までに）'],[['miso-dal','moong-dal','rajma','chana-masala','palak-paneer','egg-curry','fish-curry','chicken-stew','keema-matar','tofu-dal','komatsuna-saag','yogurt-kadhi','lauki-chana-dal','mixed-sabzi','okra-sabzi','kabocha-sabzi','anda-palak'],'1 bowl (about 1 cup) with 2 roti or ¾ cup rice, plus salad','1杯（約1カップ）＋ロティ2枚またはご飯軽く1杯＋サラダ'],
 [['khichdi','curd-rice'],'1 plate (about 1½ cups) with salad or raita','1皿（約1.5カップ）＋サラダかライタ'],
 [['chicken-tikka','tawa-fish'],'1 palm-size piece, half a plate of vegetables, and ¾ cup rice or 2 roti','手のひら大1切れ＋お皿半分の野菜＋ご飯軽く1杯かロティ2枚'],
 [['yakizakana','saba-misoni','chicken-teriyaki','tofu-steak'],'1 palm-size piece, half a plate of vegetables, a small bowl of rice and miso soup','手のひら大1切れ＋お皿半分の野菜＋ご飯茶碗軽く1杯＋みそ汁'],
 [['chicken-shorba','yasai-nabe','tori-nabe'],'1 large bowl; add a little rice if you are still hungry','大きめの器1杯。足りなければご飯を少し'],
 [['mushidori-salad','sprouts-chaat'],'1 big plate (about 2 cups)','大皿1皿（約2カップ）'],
 [['natto-rice'],'1 small bowl of rice with 1 natto pack','ご飯茶碗1杯＋納豆1パック'],[['onigiri'],'2 onigiri, with miso soup or a side salad','おにぎり2個＋みそ汁かサラダ'],
 [['miso-soup','hiyayakko','ohitashi','wakame-salad','kinpira-gobo','raita'],'1 small bowl, as a side dish','小鉢1つ（副菜として）'],
 [['edamame'],'1 handful (about ½ cup)','ひとつかみ（約½カップ）'],
 [['egg-bhurji','veg-omelette'],'2 eggs with 1–2 roti or 1 slice of toast','卵2個＋ロティ1〜2枚かトースト1枚'],[['tamagoyaki'],'2–3 slices, with a small bowl of rice and miso soup','2〜3切れ＋ご飯茶碗軽く1杯＋みそ汁'],[['chawanmushi'],'1 cup','1つ'],
 [['poha','veg-upma','dalia','masala-oats'],'1 plate (about 1 cup cooked)','1皿（調理後約1カップ）'],
 [['besan-chilla','moong-cheela'],'2 cheelas with chutney','チーラ2枚＋チャツネ'],[['idli-sambar'],'3 idlis with 1 bowl of sambar','イドゥリ3個＋サンバル1杯'],[['ragi-dosa'],'2 dosas with chutney','ドーサ2枚＋チャツネ'],
 [['ragi-malt','sattu-drink','banana-shake','green-smoothie','masala-chaas'],'1 glass (about 250 ml)','コップ1杯（約250ml）'],
 [['overnight-oats'],'1 jar (½ cup dry oats)','瓶1つ（オーツ½カップ分）'],[['yogurt-bowl'],'1 bowl (about ¾ cup yogurt)','ボウル1杯（ヨーグルト約150g）'],
 [['avocado-toast','natto-toast'],'1–2 slices','1〜2枚'],[['chicken-sandwich'],'1 sandwich (2 slices of bread)','サンドイッチ1つ（パン2枚）'],
 [['salmon-teishoku'],'1 small fillet, 1 small bowl of rice and 1 bowl of miso soup','鮭1切れ＋ご飯茶碗軽く1杯＋みそ汁1杯'],
 [['roasted-makhana'],'1 cup','1カップ'],[['roasted-chana'],'1 small handful (about ¼ cup)','小さくひとつかみ（約¼カップ）'],[['fruit-chaat'],'1 bowl (about 1 cup)','1杯（約1カップ）'],
 [['egg-chaat'],'2 eggs','卵2個'],[['salad-chicken'],'½ to 1 pack','½〜1パック'],[['yaki-imo'],'1 small sweet potato (about fist size)','小さめ1本（握りこぶし大）'],[['fish-almonds'],'1 small pack','小袋1つ']];
function portion(id){const g=POR.find(x=>x[0].includes(id));return g?(LANG==='ja'?g[2]:g[1]):''}
const SIDES=['miso-soup','hiyayakko','ohitashi','wakame-salad','kinpira-gobo','chawanmushi','edamame','raita'];
const mealOff={b:0,l:0,s:0,d:0};
function mealPicks(){const all=dishList(),used=new Set(),out={},dn=dayNum(today()),dt=profile.diet;['b','l','s','d'].forEach((k,i)=>{let L=all.filter(d=>MEAL[k].includes(d.id)&&!used.has(d.id));if(!L.length)L=all.filter(d=>SIDES.includes(d.id)&&!used.has(d.id));if(!L.length)L=all.filter(d=>!used.has(d.id));if(!L.length)L=all;
  let want=null;if(dt==='Non-veg'&&((k==='l'&&dn%2===0)||(k==='d'&&dn%2===1)))want=['non'];else if(dt==='Non-veg'&&k==='b'&&dn%3===0)want=['non','egg'];else if((dt==='Eggetarian'||dt==='Non-veg')&&k==='b'&&dn%2===1)want=['egg'];
  if(want){const W=L.filter(d=>want.includes(d.diet));if(W.length)L=W}
  const d=L[(hash(today()+k)+mealOff[k])%L.length];if(d){used.add(d.id);out[k]=d}});return out}
function renderMeals(){const P=mealPicks(),DP=dayPlan(),at=k=>{const x=DP.find(y=>y.k===k);return x?hmr(x.m,x.e):''};
 const nm={b:'Breakfast',l:'Lunch',s:'Snack',d:'Dinner'};
 $('#meals').innerHTML=['b','l','s','d'].map(k=>{const d=P[k];if(!d)return'';const t=Lx(d);return`<div class="meal"><div class="mwhen"><b>${T(nm[k])}</b><small data-notr>${at(k)}</small></div>
  <span class="mdot" style="background:${d.col}" aria-hidden="true"></span><div class="mname" data-notr><b>${esc(t.n)}</b><small>${esc(t.d)}</small>${portion(d.id)?`<span class="mpor">${LANG==='ja'?'目安':'Portion'}: ${esc(portion(d.id))}</span>`:''}</div>
  <div class="mbtns"><button type="button" class="link" data-dish="${d.id}">${T('See')}</button><button type="button" class="mswap" data-swap="${k}" aria-label="${T('Another idea')}" title="${T('Another idea')}">↻</button></div></div>`}).join('');
 const w=wantWeight();$('#wHabits').hidden=!w;
 if(w)$('#wHabits').innerHTML=['Half your plate vegetables, a quarter protein, a quarter roti or rice','A glass of water before each meal',`Dinner by ${at('d').split('–')[1]||at('d')}, then a 10-minute walk`,'Fried snacks and sweets: keep them for special days','Eat slowly and stop when you feel comfortably full'].map(x=>`<li>${T(x)}</li>`).join('');
 $('#mealsSub').textContent=T(w?'For steady, healthy weight. No calorie counting.':'Healthy ideas for today. Tap ↻ for another idea.')}
$('#meals').addEventListener('click',e=>{const b=e.target.closest('[data-swap]');if(!b)return;mealOff[b.dataset.swap]++;renderMeals()});
function renderFood(){renderMeals();setTimeout(heroAll,0);const fm=foodMode();$('#fdMode').hidden=!showFoodMode();$$('#fdMode button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===fm));setPicked('fdGood',[foodGood]);
 const list=dishList(foodGood==='all'?null:foodGood);
 $('#fdSub').textContent=!showFoodMode()?'Indian home food for skin, hair, gut and energy.':fm==='Both'?'Indian and Japanese home food.':fm==='Japanese'?'Healthy Japanese home food. Tap “Both” to add Indian dishes.':'Healthy Indian home food. Tap “Both” to add Japanese dishes.';
 const ateT=new Set((entries[today()]||{}).ate||[]);const dcard=d=>{const t=Lx(d),at=ateT.has(d.id);return`<button type="button" class="dish${at?' ate':''}" data-dish="${d.id}">${at?`<span class="atebadge">${T('Eaten today ✓')}</span>`:''}${dishArt(d)}<div data-notr><h4>${esc(t.n)}</h4><p>${esc(t.d)}</p></div><div class="tags">${dietTag(d)}</div></button>`};
 const FU1=['indo-jp-bowl','paneer-onigiri','matcha-chai','miso-dal'],fu=DATA.dishes.filter(d=>d.c==='fu'&&dietOk(d)&&(inJP()||!JP_ONLY.includes(d.id))).sort((x,y)=>(FU1.includes(y.id)?1:0)-(FU1.includes(x.id)?1:0));$('#fuCard').hidden=!fu.length;$('#fuGrid').innerHTML=fu.map(dcard).join('');
 $('#dishGrid').innerHTML=list.length?list.map(d=>{const t=Lx(d),at=ateT.has(d.id);return`<button type="button" class="dish${at?' ate':''}" data-dish="${d.id}">${at?`<span class="atebadge">${T('Eaten today ✓')}</span>`:''}${dishArt(d)}<div data-notr><h4>${esc(t.n)}</h4><p>${esc(t.d)}</p></div><div class="tags">${dietTag(d)}</div></button>`}).join(''):`<p class="empty">${T('No dishes match. Try another filter.')}</p>`}
chips('fdGood',[['all','All'],...GOODS],2);
$('#fdMode').addEventListener('click',async e=>{const b=e.target.closest('[data-mode]');if(!b||b.dataset.mode===foodMode())return;profile={...profile,food:b.dataset.mode};localSave();renderFood();renderPlate();renderMe();if(uid)await put('profile',profile)});
$('#fdGood').addEventListener('change',()=>{foodGood=picked('fdGood')[0]||'all';renderFood()});
document.addEventListener('click',e=>{const a=e.target.closest('[data-ate]');if(a){e.preventDefault();const id=a.dataset.ate;toggleAte(id).then(()=>{if(!$('#sheetWrap').hidden)openDish(id)});return}
 const d=e.target.closest('[data-dish]');if(d){openDish(d.dataset.dish);return}
 const bt=e.target.closest('[data-backto]');if(bt){go(bt.dataset.backto);return}
 const tb=e.target.closest('[data-tab]');if(tb&&!tb.closest('.tabbar,#sidenav')){go(tb.dataset.tab)}});

/* progress: streak and week */
/* ---------- v8: Today's 3 ----------
   Three small tasks a day: check-in, water, and one more that rotates by day from the user's concerns.
   Tasks tick themselves when the user logs the thing anywhere in the app. All 3 done = a streak day. */
const V8='2026-12-10';
const dayNum=d=>Math.floor(new Date(d+'T12:00:00')/864e5);
function t3Tasks(){const t=entries[today()]||{},c=profile.concerns||[],h=new Date().getHours(),r=routine(),G=glasses(),wn=G;
 const care=k=>((t.care||{})[k]||[]).length>0;
 const T={
  checkin:{ic:'☺',t:'Check in',s:'How do you feel? 30 seconds',done:t.energy!=null,go:'Start',act:'log'},
  water:{ic:'💧',t:`Drink ${wn} glasses`,s:`${Math.min(t.water||0,wn)} of ${wn} so far`,done:(t.water||0)>=wn,go:'+ Glass',act:'water'},
  skin:sinceWake()<510?{ic:'✿',t:'Morning skincare',s:`${r.am.length} short steps`,done:(t.am||[]).length>=r.am.length,go:'Open',act:'am'}
           :{ic:'☾',t:'Night skincare',s:`${r.pm.length} short steps`,done:(t.pm||[]).length>=r.pm.length,go:'Open',act:'pm'},
  period:{ic:'◉',t:'Log your period today',s:'Flow and cramps, or “No period”',done:'flow' in t||'period' in t,go:'Open',act:'care:cycle'},
  food:{ic:'🥗',t:'Eat one healthy dish',s:"Pick from today's plate",done:(t.ate||[]).length>0,go:'See',act:'plate'},
  sleep:{ic:'☾',t:'Log last night’s sleep',s:'Two taps',done:t.sleep!=null,go:'Open',act:'sleep'},
  hair:{ic:'✦',t:'One hair-care step',s:'From your hair routine',done:care('hair'),go:'Open',act:'care:hair'},
  lips:{ic:'◡',t:'One lip-care step',s:'Balm, water or a gentle scrub',done:care('lips'),go:'Open',act:'care:lips'},
  back:{ic:'⌇',t:'5-minute back stretch',s:'Gentle moves in Care',done:care('back'),go:'Open',act:'care:back'},
  walk:{ic:'🚶',t:'10-minute walk after dinner',s:'Slow and easy is fine',done:!!t.walk,go:'Done',act:'walk'},
  gut:{ic:'◍',t:'One step for your tummy',s:'Fermented food, fibre or water',done:care('gut'),go:'Open',act:'care:gut'}};
 const pool=[];
 if(c.includes('Acne')||c.includes('Dry skin')||!c.length)pool.push('skin');
 if(periodOn())pool.push('period');
 if(c.includes('Hair fall'))pool.push('hair');
 if(c.includes('Chapped lips'))pool.push('lips');
 if(c.includes('Back pain')||c.includes('Body ache'))pool.push('back');
 if(c.includes('Tummy'))pool.push('gut');
 if(c.includes('Manage weight'))pool.push('walk','walk');
 if(c.includes('Tiredness'))pool.push('sleep');
 pool.push('food');
 /* on a period day, the period task always comes first in the pool */
 const third=periodOn()&&(t.period||isPeriodSoon())?'period':pool[dayNum(today())%pool.length];
 return ['checkin','water',third].map(k=>({k,...T[k]}))}
function isPeriodSoon(){try{const ci=cycleInfo();return !ci.none&&(ci.on||ci.late>=-2)}catch(e){return false}}
function streakDays(){let s=0;const t=entries[today()]||{};for(let i=t.t3?0:1;i<400;i++){const d=shift(today(),-i),e=entries[d];
  const ok=e&&(e.t3||(d<V8&&(e.energy!=null||e.acne!=null||e.back!=null||e.poop||e.water)));if(ok)s++;else break}return s}
let t3Celebrated=null;
function renderT3(){const L=t3Tasks(),n=L.filter(x=>x.done).length,st=streakDays(),t=entries[today()]||{};
 {const c=$('#hiCheer');if(c){const msg=n===3?'You did it today! See you tomorrow ✨':st>=2?`🔥 ${st}-day streak. Keep it going!`:n===0?'Small steps count. Start with a glass of water 💧':`Good going! ${3-n} more for today 🌿`;
  const tx=T(msg);if(c.textContent!==tx){c.textContent=tx;if(!calm()){c.classList.remove('pop');void c.offsetWidth;c.classList.add('pop')}}}}
 $('#next').innerHTML=`<div class="t3head"><h3>${T("Today's 3")}</h3><span class="streakpill${st?'':' zero'}" title="${T('Days in a row')}">🔥 ${st?T(st===1?'1 day':st+' days'):T('Start a streak')}</span></div>
 <ul class="t3list">${L.map(x=>`<li class="${x.done?'done':''}"><span class="t3ic" aria-hidden="true">${x.done?'✓':x.ic}</span><div class="t3txt"><b>${T(x.t)}</b><small>${T(x.done?'Done':x.s)}</small></div>${x.done?'':`<button type="button" data-act="${x.act}">${T(x.go)}</button>`}</li>`).join('')}</ul>
 <p class="t3foot">${n===3?T(st>1?`All done. ${st} days in a row!`:'All done. See you tomorrow!'):T(`${n} of 3 done · finish all 3 to keep your streak`)}</p>`;
 if(n===3&&!t.t3&&t3Celebrated!==today()){t3Celebrated=today();setTimeout(async()=>{await saveEntry(today(),{t3:true});const s2=streakDays();burst($('#next'));
  toast([3,7,14,21,30,50,100].includes(s2)?`${s2}-day streak! Amazing.`:'All 3 done today!')},50)}}
$('#next').addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
 if(a==='water')addWater(1);
 else if(a==='log')openCheckin();
 else if(a==='am'||a==='pm'){$('#'+(a==='pm'?'pmBtn':'amBtn')).click();$('#c-skin').open=true;$('#c-skin').scrollIntoView({behavior:'smooth',block:'center'})}
 else if(a==='sleep'){$('#c-sleep').open=true;$('#c-sleep').scrollIntoView({behavior:'smooth',block:'center'})}
 else if(a==='walk'){saveEntry(today(),{walk:true});toast('Nice walk!')}
 else if(a==='plate')$('#c-plate').scrollIntoView({behavior:'smooth',block:'center'});
 else if(a.startsWith('care:')){careKey=a.slice(5);go('caredetail')}});
/* ---------- v8: first-time welcome (3 steps, shown once) ---------- */
let wlcShown=false,deferredInstall=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e});
function maybeWelcome(){if(wlcShown||!profile.onboarded||profile.welcomed||$('#app').hidden||view==='privacy'||view==='about')return;setTimeout(()=>{if(!profile.welcomed&&$('#sheetWrap').hidden)openWelcome()},900)}
const isIOS=()=>/iPhone|iPad|iPod/i.test(navigator.userAgent),isAndroid=()=>/Android/i.test(navigator.userAgent),standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone;
function openWelcome(step=1){wlcShown=true;if(!profile.welcomed){profile={...profile,welcomed:today()};localSave();put('profile',profile)}
 const nm=(user&&user.displayName||profile.name||'').split(' ')[0],dots=`<div class="wdots" aria-hidden="true">${[1,2,3].map(i=>`<i class="${i===step?'on':''}"></i>`).join('')}</div>`;
 const L=t3Tasks();let h;
 if(step===1)h=`${dots}<div class="wart">🌱</div><h2 id="sheetTitle">${T('Your plan is ready')}${nm?(LANG==='ja'?'、'+esc(nm)+'さん':', '+esc(nm)):''}</h2>
  <p class="sub">${T('Every day you get 3 small tasks made for you. Finish all 3 to grow your streak.')}</p>
  <ul class="wlist">${L.map(x=>`<li><span>${x.ic}</span>${T(x.t)}</li>`).join('')}</ul>
  <button class="btn" type="button" data-w="2">${T('Next')}</button>`;
 else if(step===2){const did=((entries[today()]||{}).water||0)>0;
  h=`${dots}<div class="wart">💧</div><h2 id="sheetTitle">${T('Try your first one')}</h2>
  <p class="sub">${T('Had a glass of water today? Tap to log it. That is all it takes.')}</p>
  <button class="wbig${did?' done':''}" type="button" id="wWater" ${did?'disabled':''}>${did?T('✓ Logged. Nice start!'):T('+ 1 glass of water')}</button>
  <button class="btn" type="button" data-w="3">${T(did?'Next':'Skip for now')}</button>`}
 else{const mob=isIOS()||isAndroid(),canInstall=mob&&!!deferredInstall&&!standalone();
  h=`${dots}<div class="wart">📲</div><h2 id="sheetTitle">${T('See you tomorrow')}</h2>
  <p class="sub">${T(mob?'Put My Body Check on your home screen so it opens like an app, one tap a day.':'Keep My Body Check one click away, so checking in takes a few seconds a day.')}</p>
  ${standalone()?`<p class="note">${T('Already on your home screen. Great!')}</p>`:canInstall?`<button class="btn soft" type="button" id="wInstall">${T('Add to home screen')}</button>`:
   !mob?`<div class="howto"><p><b>${T('On this computer')}</b></p><p>${T(/Mac/i.test(navigator.platform||navigator.userAgent)?'Press ⌘+D to bookmark this page.':'Press Ctrl+D to bookmark this page.')}</p><p><b>${T('On your phone')}</b></p><p>${T('Open the same link and add it to your home screen. It is just a shortcut, nothing to download.')}</p></div>`:
   `<div class="howto"><p><b>${T(isIOS()?'iPhone (Safari)':'Android (Chrome)')}</b></p><p>${T(isIOS()?'Tap the Share button (the square with an arrow), then “Add to Home Screen”.':'Tap ⋮ at the top right, then “Add to Home screen”.')}</p><p class="note">${T('It is just a shortcut, nothing to download.')}</p></div>`}
  <button class="btn" type="button" data-w="done">${T('Start my day')}</button>`}
 openSheet(h,()=>{$('#sheetBody').classList.add('welcome');
  const ww=$('#wWater');ww&&ww.addEventListener('click',()=>{addWater(1);burst(ww);openWelcome(2)});
  const wi=$('#wInstall');wi&&wi.addEventListener('click',async()=>{try{deferredInstall.prompt();await deferredInstall.userChoice}catch(e){}deferredInstall=null;openWelcome(3)});
  $$('#sheetBody [data-w]').forEach(b=>b.addEventListener('click',()=>{const v=b.dataset.w;if(v==='done'){closeSheet();$('#sheetBody').classList.remove('welcome');go('today');burst($('#next'))}else openWelcome(+v)}))})}
$('#tryBtn').addEventListener('click',()=>{guest=true;try{localStorage.setItem('bc-guest','1')}catch(e){}enterApp();if(auth&&!triedAnon){triedAnon=true;auth.signInAnonymously().catch(()=>{})}});
function renderGuestBar(){const g=guest&&!user,el=$('#guestBar');if(!el)return;el.hidden=!g;
 if(g){const d=Object.keys(entries).length;let later='';try{later=localStorage.getItem('bc-nudge')||''}catch(e){}
  const strong=d>=2&&later!==today();el.classList.toggle('strong',strong);const gl=$('#guestLater');if(gl)gl.hidden=!strong;
  if(strong){$('#guestText').innerHTML=`<b>${esc(T('You have used My Body Check on {n} days 🎉').replace('{n}',d))}</b><span>${esc(T('Save your progress with a free account. It takes 20 seconds, and your check-ins stay safe on any device.'))}</span>`;$('#guestSignup').textContent=T('Save my progress')}
  else{$('#guestText').textContent=T(d>=2?'Your progress is linked to this browser only. Create a free account to keep it safe and use it on any device.':'You are trying My Body Check. Create a free account any time to keep your progress.');$('#guestSignup').textContent=T('Create free account')}}}
$('#guestLater')&&$('#guestLater').addEventListener('click',()=>{try{localStorage.setItem('bc-nudge',today())}catch(e){}renderGuestBar()});
$('#guestSignup').addEventListener('click',()=>{setMode('signup');screen('auth');$('#tryBtn').textContent=T('Continue without an account');window.scrollTo(0,0)});
function renderStreak(){let s=streakDays();
 const w=last7().map(x=>x.e).filter(Boolean),ci=w.filter(e=>e.energy!=null||e.acne!=null||e.back!=null||e.poop).length,wa=avg(w,e=>e.water),ate=w.reduce((n,e)=>n+((e.ate||[]).length),0);
 $('#streak').innerHTML=`<div class="tile"><b>${s}</b><span>day streak</span></div><div class="tile"><b>${ci}/7</b><span>check-ins this week</span></div><div class="tile"><b>${wa==null?'–':wa.toFixed(1)}</b><span>glasses a day</span></div><div class="tile"><b>${ate}</b><span>healthy dishes eaten</span></div>`}

/* banner photos load only when listed in data.js photos (e.g. "hero", "plans"), so no missing-file errors */
const HERO=['indo-jp-bowl','palak-paneer','miso-soup','paneer-onigiri','idli-sambar','ragi-dosa','tofu-steak','matcha-chai','poha','yaki-imo'];
function heroList(){const P=new Set(DATA.photos||[]);let L=HERO.filter(id=>{const d=DATA.dishes.find(x=>x.id===id);return d&&d.diet==='veg'&&!d.jain===false||d&&d.diet==='veg'});
 try{if(profile&&profile.onboarded){const pool=dishList().filter(d=>P.has(d.id));const fu=pool.filter(d=>d.c==='fu'),rest=pool.filter(d=>d.c!=='fu');const day=Math.floor(Date.now()/864e5);
  const mix=[];const seen=new Set();const SIM={'komatsuna-saag':'saag','palak-paneer':'saag','anda-palak':'saag','moong-dal':'dal','tofu-dal':'dal','miso-dal':'dal','lauki-chana-dal':'dal','salad-chicken':'chk','mushidori-salad':'chk','yakizakana':'salmon','salmon-teishoku':'salmon','natto-rice':'natto','natto-toast':'natto','besan-chilla':'chilla','moong-cheela':'chilla','masala-oats':'oats','overnight-oats':'oats'};const grp=d=>SIM[d.id]||d.id;const pick=arr=>{for(let k=0;k<arr.length;k++){const d=arr[(k*7+day)%arr.length];if(!seen.has(d.col)&&!seen.has(grp(d))){seen.add(d.col);seen.add(grp(d));return d}}for(let k=0;k<arr.length;k++){const d=arr[(k*7+day)%arr.length];if(!seen.has(grp(d))){seen.add(grp(d));return d}}return arr[day%arr.length]};
  const A=rest.slice(),B=fu.slice();while(mix.length<10&&(A.length||B.length)){const src=(mix.length%3===2&&B.length)?B:(A.length?A:B);const d=pick(src);mix.push(d.id);src.splice(src.indexOf(d),1)}
  if(mix.length)L=mix}}catch(e){}
 return L}
function heroFill(el){const L=heroList(),w=el.clientWidth||600,h=el.clientHeight||150,n=Math.max(1,Math.min(L.length,Math.round(w/h*0.9))),key=n+'|'+L.slice(0,n).join();if(el.dataset.k===key)return;el.dataset.k=key;el.classList.add('collage');el.innerHTML=L.slice(0,n).map(id=>`<img alt="" loading="lazy" src="images/food/${id}.jpg">`).join('')}
function heroAll(){$$('[data-photo=hero]').forEach(heroFill)}
addEventListener('resize',()=>{clearTimeout(window._hr);window._hr=setTimeout(heroAll,150)});
new MutationObserver(()=>{clearTimeout(window._hm);window._hm=setTimeout(heroAll,60)}).observe(document.body,{attributes:true,subtree:true,attributeFilter:['hidden','class']});
setTimeout(heroAll,0);
$$('[data-photo]').forEach(el=>{const id=el.dataset.photo;if(id==='hero')return;if((DATA.photos||[]).includes(id)){const i=new Image();i.alt='';i.src=`images/food/${id}.jpg`;i.onerror=()=>i.remove();el.appendChild(i)}});
/* ---------- start ---------- */
trAll();
function enterApp(){screen('app');renderAll();if(location.hash==='#privacy'){backTo=(user||guest)?'today':'auth';if(!(user||guest))chrome(false);go('privacy')}else{go('today');if(!auth||guest)maybeOnboard()}}
if(/Instagram|FBAN|FBAV/i.test(navigator.userAgent))$('#igNote').hidden=false;
const cfgOk=window.firebase&&FIREBASE_CONFIG.apiKey;
if(cfgOk){try{firebase.initializeApp(FIREBASE_CONFIG);auth=firebase.auth();db=firebase.firestore()}catch(e){auth=null;db=null}}
if(auth&&auth.getRedirectResult)auth.getRedirectResult().catch(e=>aerr(nice(e)));
if(!auth){guest=true;enterApp()}
else{
 if(guest)enterApp();
 setTimeout(()=>{if(!$('#boot').hidden){location.hash==='#privacy'?enterApp():screen('auth')}},8000);
 auth.onAuthStateChanged(u=>{
  if(u&&u.isAnonymous){track(u);user=null;uid=null;if(unsub){unsub();unsub=null}if(!guest){auth.signOut().catch(()=>{});screen('auth');return}if($('#app').hidden)enterApp();return}
  if(u){track(u);user=u;uid=u.uid;if(guest){guest=false;try{localStorage.removeItem('bc-guest')}catch(e){}}startSync();enterApp();return}
  user=null;uid=null;if(unsub){unsub();unsub=null}
  if(guest){if($('#app').hidden)enterApp();if(!triedAnon){triedAnon=true;auth.signInAnonymously().catch(()=>{})}return}
  if(location.hash==='#privacy'){enterApp();return}
  screen('auth')})}

/* v11.8 logo goes home */
$('#sideHome').addEventListener('click',e=>{e.preventDefault();const t=document.querySelector('[data-tab=today]');t&&t.click();scrollTo(0,0)});
$$('[data-home]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();const b=a.closest('section').querySelector('[data-back]');b&&b.click();scrollTo(0,0)}));
}
