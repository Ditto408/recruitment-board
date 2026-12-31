'use strict';
const $=id=>document.getElementById(id), DAY=86400000;
const statuses={open:'报名中',button:'官网可投',soon:'即将报名',verify:'待核实',closed:'已截止',saved:'我的收藏'};
const types=['公务员与选调','明确事业编','事业单位待核','编外与备案制','国央企','其他企业'];
const typeCodes=['civil','staff','pending','contract','state','company'];
const regions=['山东','江苏','浙江','上海','河北','河南','安徽'];
const titles={board:'近期报名',audit:'招考公告与核验记录',sources:'市县排查与官方入口'};
const esc=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const time=x=>x?Date.parse(x.slice(0,10)+'T'+(x.slice(11)||'00:00')+':00+08:00'):NaN;
const date=x=>new Date(x+28800000).toISOString().slice(0,10);
const short=x=>x?x.slice(5).replace('-','/'):'';
const end=j=>time(j.end)+(j.end?.length===10?DAY:0);
const link=(u,l,primary=false)=>u?'<a class="'+(primary?'primary':'')+'" rel="noopener noreferrer" target="_blank" href="'+esc(u)+'">'+esc(l)+' ↗</a>':'';
const icon=$('favorites').querySelector('svg').outerHTML;
const storeKey='recruitment-calendar-saved-v1';
let data,rows=[],view='board',tab='open',type='',area='',picked='',clock=Date.now(),favorites=new Set(),dialogJob=null;
let offset=0;
try{favorites=new Set(JSON.parse(localStorage.getItem(storeKey)||'[]'))}catch{}
function state(j){
 if(j.mode==='closed'||clock>=end(j))return 'closed';
 if(j.mode==='verify')return 'verify';
 if(clock<time(j.start))return 'soon';
 if(j.mode==='button')return clock-time(j.checked)<DAY?'button':'verify';
 return 'open';
}
function inTab(k){return data.jobs.filter(j=>k==='saved'?favorites.has(j.id):state(j)===k)}
function badge(j){
 const cls={'明确事业编':'confirm','公务员与选调':'confirm','事业单位待核':'review','其他企业':'other','编外与备案制':'other'};
 return '<span class="tag '+(cls[j.nature]||'')+'">'+esc(j.nature)+'</span>';
}
function mark(j){
 const active=favorites.has(j.id);
 return '<button class="save '+(active?'on':'')+'" data-save="'+esc(j.id)+'" aria-pressed="'+active+'" aria-label="'+(active?'取消收藏':'收藏')+esc(j.title)+'">'+icon+'</button>';
}
function selectButton(val,label,n,on){return '<button data-val="'+esc(val)+'" class="'+(on?'on':'')+'" aria-pressed="'+on+'">'+esc(label)+'<b>'+n+'</b></button>'}
function drawHeader(){
 const o=inTab('open'),count=o.filter(j=>j.nature==='明确事业编').length,maybe=o.filter(j=>j.nature==='事业单位待核').length;
 $('heading').textContent=titles[view];
 $('range').hidden=view!=='board';
 $('summary').textContent=({board:'报名中 '+o.length+' 项，其中明确事业编 '+count+' 岗（'+new Set(o.filter(j=>j.nature==='明确事业编').map(j=>j.org)).size+' 家单位），事业单位编制待核 '+maybe+' 岗。',audit:'按批次查看招考、人才引进和计划变更。报名阶段按公告时间显示，详细资格请查岗位表。',sources:'点击省市筛选区县。单篇线索可用于追查新一轮公告，未读到的地方仍需补查。'})[view];
 $('stamp').textContent='数据更新 '+data.updated+'（北京时间）';
 $('favCount').textContent=inTab('saved').length;
 $('favorites').classList.toggle('on',view==='board'&&tab==='saved');
 for(const k of Object.keys(titles))$(k).hidden=k!==view;
 document.querySelectorAll('nav button').forEach(b=>{if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
}
function calendar(){
 const today=date(clock);let html='';
 $('prevDates').disabled=offset<=0;$('nextDates').disabled=offset>=50;
 $('dateRange').textContent=short(date(clock+DAY*offset))+' – '+short(date(clock+DAY*(offset+9)));
 for(let i=0;i<10;i++){
  const day=date(time(today)+(i+offset)*DAY),key=day.slice(5).replace('-','/');
  const starts=inTab('soon').filter(j=>j.start.slice(0,10)===day).length;
  const ends=inTab('open').filter(j=>displayEnd(j).slice(0,10)===day).length;
  const el=starts||ends?'button':'div';
  html+='<'+el+' class="slot '+(day===today?'today ':'')+(day===picked?'active':'')+'" data-day="'+day+'" '+(el==='button'?'aria-pressed="'+(day===picked)+'"':'')+'><span class="day"><strong>'+key+'</strong><span class="dow">'+(day===today?'今天':'周'+'日一二三四五六'[new Date(day).getUTCDay()])+'</span></span>'+(ends?'<b class="until">'+ends+' 岗截止</b>':'')+(starts?'<b class="begin">'+starts+' 岗开报</b>':'')+'</'+el+'>';
 }
 $('calendar').innerHTML=html;
 const urgent=inTab('verify').filter(j=>j.end&&j.end.slice(0,10)===today),late=clock-time(data.updated)>=DAY;
 $('warning').hidden=!urgent.length&&!late;
 $('warning').innerHTML=late?'最近一次采集已超过 24 小时。报名时间按上次公告推算，请复核官方页面。':urgent.length?'<button id="urgent">'+urgent.length+' 个待核实岗位今天截止</button>，未计入报名中。':'';
}
function eventDay(j){return (state(j)==='soon'?j.start:displayEnd(j))?.slice(0,10)}
function matches(j,skip=''){
 if(skip!=='area'&&area&&!j.regions.includes(area))return false;
 if(skip!=='type'&&type&&type!==j.nature)return false;
 if($('field').value&&$('field').value!==j.field)return false;
 const haystack=[j.title,j.org,j.city,j.extension?'中国广电山东网络有限公司 拓展 不限专业':'',j.regions.join(' '),j.nature,j.field,j.degree,j.major,j.rule,j.code,j.batch].join(' ').toLowerCase();
 return $('search').value.toLowerCase().trim().split(/\s+/).every(w=>haystack.includes(w));
}
function timing(j){
 const k=state(j),s=short(j.start),e=short(displayEnd(j)),h=clock-time(j.checked);
 if(k==='open')return [e+' 截止',j.end.length===10?'公告未注明时刻':j.start?s+' 起':'已开放报名',time(j.end)-clock<=3*DAY?'red':''];
 if(k==='soon')return [s+' 开报',e+' 截止','green'];
 if(k==='button')return ['官网显示投递按钮','未列截止日期','green'];
 if(k==='verify')return [e?e+' 截止':'待核实',j.mode==='button'&&h>=DAY?'入口待复查':'资格或余量待核','red'];
 return ['已截止',e,''];
}
function article(j){
 const [head,tail,cls]=timing(j);
 return '<article class="job"><div><h3><button data-job="'+esc(j.id)+'">'+esc(j.title)+'</button>'+(j.code?'<small>'+esc(j.code)+'</small>':'')+badge(j)+'</h3><p class="org">'+esc(j.org)+'</p><div class="meta">'+[j.city,j.field,j.degree,j.people?'计划 '+j.people+' 人':'人数未列'].map(t=>'<span>'+esc(t)+'</span>').join('')+'</div></div><div class="when"><b class="'+cls+'">'+esc(head)+'</b>'+esc(tail)+'</div><div class="limit">'+esc(j.major)+'</div><div class="actions">'+mark(j)+'<button data-job="'+esc(j.id)+'" class="primary">要求与报名</button></div></article>';
}
const topicKeys=['all','counties','public','talent','selection','delta','qingxuan','zaozhuang','shandong','linyi','updated'];
let topic='all',scope='public';
const isPublic=r=>!/(?:国企|企业招聘|就业见习|专家征集)/.test(r.kind||'')&&r.status!=='国企性质';
const focus=r=>isPublic(r)&&/山东|江苏|上海|浙江/.test(r.region||'');
const talent=r=>focus(r)&&/选调生|选调$|选育计划|选聘|优选|泉优|菁英|优才|青选|人才引进|紧缺人才|储备人才|储备计划|引进.{0,12}(人才|毕业生)/.test(r.title+' '+r.kind);
const publicJob=j=>types.indexOf(j.nature)>=0&&types.indexOf(j.nature)<4;
const displayEnd=r=>r.end?.endsWith(' 00:00')?date(time(r.end)-1)+' 24:00':r.end;
const restricted=r=>['条件不符','岗位限制','专业限制','取证限制'].includes(r.status);
function watch(){
 const ads=data.audit.filter(r=>focus(r)&&!restricted(r)&&['报名中','即将报名'].includes(stage(r)));
 const opening=ads.filter(r=>stage(r)==='即将报名').sort((a,b)=>time(a.start)-time(b.start))[0];
 const reserve=ads.filter(r=>talent(r)&&stage(r)==='报名中').sort((a,b)=>end(a)-end(b))[0];
 const close=inTab('open').filter(j=>j.nature==='明确事业编'||j.nature==='公务员与选调').sort((a,b)=>end(a)-end(b))[0];
 const parts=[];
 if(opening)parts.push([short(opening.start)+' 开报',opening.title,opening.kind==='储备人才'?'合同制储备':opening.kind,opening.title]);
 if(close){const ad=ads.find(r=>r.source===close.source);parts.push([short(displayEnd(close))+' 截止',ad?.title||close.org+' · '+close.title,close.nature,ad?.title||'',ad?'':close.id])}
 const next=inTab('soon').filter(j=>j.nature==='明确事业编'||j.nature==='公务员与选调').sort((a,b)=>time(a.start)-time(b.start))[0];
 if(next&&parts.length<3)parts.push([short(next.start)+' 开报',next.org+' · '+(next.code||next.title),next.nature,'',next.id]);
 if(reserve&&parts.length<3)parts.push([short(displayEnd(reserve))+' 截止',reserve.title,reserve.kind==='储备人才'?'合同制储备':reserve.kind,reserve.title]);
 $('watch').innerHTML=parts.map(([d,t,n,q,id])=>'<button '+(id?'data-job="'+esc(id)+'"':'data-notice="'+esc(q)+'"')+'><span>'+esc(d)+'</span><strong>'+esc(t)+'</strong><small>'+esc(n)+'　↗</small></button>').join('');
}

function included(r){
 if(topic==='counties')return focus(r)&&r.countyReview===true;
 if(topic==='public')return focus(r);
 if(topic==='talent')return talent(r)||focus(r)&&r.kind==='人才引进';
 if(topic==='selection')return focus(r)&&['选调生','选调','选调后续'].includes(r.kind);
 if(topic==='delta')return focus(r)&&/江苏|浙江|上海/.test(r.region);
 if(topic==='qingxuan')return r.title.includes('青选计划');
 if(topic==='zaozhuang')return r.region?.includes('枣庄');
 if(topic==='linyi')return r.title.includes('临沂');
 if(topic==='shandong')return r.region?.includes('山东')&&isPublic(r);
 if(topic==='updated')return !!r.change;
 return true;
}
function stage(r){
 if(r.status==='已截止'||clock>=end(r))return '已截止';
 if(r.status==='见习')return '见习报名';
 if(r.start&&clock<time(r.start))return '即将报名';
 if(['余量待核','岗位待核'].includes(r.status))return r.status;
 if(r.end)return '报名中';
 return r.status;
}
function matchAd(r,v){
 const terms=v.trim().replace(/[·]/g,'').toLowerCase().replaceAll('事业编制','事业单位').replaceAll('事业编','事业单位').replaceAll('“','').replaceAll('”','').split(/\s+/);
 const combined=[r.title,r.kind,r.region,r.reason,r.origin,r.status,r.kind==='事业编'?'事业单位':'',r.kind==='人才选聘'?'事业单位':''].join('').replace(/[·\s“”]/g,'').replaceAll('事业编制','事业单位').replaceAll('事业编','事业单位').toLowerCase();
 return terms.every(t=>combined.includes(t)||combined.includes(t.replace('市直','').replace('市事业','事业')));
}
function auditCard(r){
 const tag=stage(r),when=r.start&&r.end?r.start+' 至 '+displayEnd(r):r.end?'截止 '+displayEnd(r):'';
 const count=[r.positions?r.positions+' 岗':'',r.plan?(r.revised!=null?'原计划 '+r.plan+' 人，调整后 '+r.revised+' 人':'计划 '+r.plan+' 人'):''].filter(Boolean).join(' · ');
 const badgeClass=tag==='报名中'?'confirm':tag==='已截止'?'other':'review';
 return '<article class="record"><span class="tag '+badgeClass+'">'+esc(tag)+'</span><div><h3>'+esc(r.title)+'</h3><div class="facts">'+[r.region,r.kind,restricted(r)||r.status==='岗位待核'&&tag!=='岗位待核'?r.status:'',count,when].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('')+'</div><p>'+esc(r.reason)+'</p>'+(r.origin?'<small>线索与核验　'+esc(r.origin)+'</small>':'')+'</div><div class="noticeLinks">'+link(r.source,r.source===r.apply?'公告与报名':'官方原文')+link(r.apply!==r.source?r.apply:null,'报名入口')+link(r.change,'变更公告')+link(r.sheet,r.change&&r.title.includes('青选')?'取消明细':'岗位表')+'</div></article>';
}
function drawAudit(){
 $('auditItems').dataset.minute=String(Math.floor(clock/60000));
 const f=$('astage').value,q=$('aq').value;
 const rk=r=>stage(r)==='已截止'?4:r.status==='待发公告'?2.5:restricted(r)?(stage(r)==='报名中'?1.5:2.8):stage(r)==='报名中'?1:stage(r)==='即将报名'||stage(r)==='见习报名'?2:3;
 const found=data.audit.filter(r=>included(r)&&matchAd(r,q)&&(!f||stage(r)===f||f==='其他与待核'&&!['报名中','即将报名','已截止'].includes(stage(r))));
 found.sort((a,b)=>rk(a)-rk(b)||(rk(a)===4?(b.end||'').localeCompare(a.end||''):(a.end||'9999').localeCompare(b.end||'9999')));
 document.querySelectorAll('#topics button').forEach(b=>{b.classList.toggle('selected',b.dataset.topic===topic);b.setAttribute('aria-pressed',String(b.dataset.topic===topic))});
 const amount=name=>found.filter(r=>stage(r)===name).length;
 $('auditCount').textContent=found.length+' 条记录　'+amount('报名中')+' 批处在报名期　'+amount('即将报名')+' 批将开报'+(amount('见习报名')?'　另有 '+amount('见习报名')+' 批见习在报名':'')+(amount('余量待核')?'　'+amount('余量待核')+' 批余量待核':'')+'。报名阶段按整批公告统计，含资格受限批次。录用性质与个人资格请看具体岗位。';
 $('auditItems').innerHTML=found.map(auditCard).join('')||'<div class="empty">没有符合筛选条件的公告。<button data-topic="all" class="primary">查看全部公告</button></div>';
}
function openAudit(which,query=''){
 if(!data)return;
 topic=topicKeys.includes(which)?which:'all';$('aq').value=query;$('astage').value='';
 go('audit');
}
$('aq').oninput=()=>{if(data)drawAudit()};$('astage').onchange=()=>{if(data)drawAudit()};
$('clearAudit').onclick=()=>openAudit('all');


function readRoute(){
 const [section,code]=location.hash.slice(1).split('/');
 if(!section)return;
 if($('details').open)$('details').close();
 reset();offset=0;
 view=['sources','audit'].includes(section)?section:'board';
 tab=['open','soon','button','verify','closed'].includes(section)?section:'open';
 topic=view==='audit'&&topicKeys.includes(code)?code:'all';
 scope=code==='extended'?'extra':code==='core'?'core':code==='public'?'public':'all';
 $('aq').value='';$('astage').value='';
 if(view==='board')type=types[typeCodes.indexOf(code)]||'';
}
function syncRoute(){
 const list=tab==='saved'||picked?'open':tab;
 const category=type&&tab!=='saved'&&!picked?'/'+typeCodes[types.indexOf(type)]:'';
 const flag=category||(!picked&&tab!=='saved'?'/'+(scope==='extra'?'extended':scope):'');
 const target=view==='audit'&&topic!=='all'?'audit/'+topic:view!=='board'?view:list==='open'&&(flag==='/public'||!flag)?'':list+flag;
 if(location.hash.slice(1)!==target)history.replaceState(null,'',location.pathname+location.search+(target?'#'+target:''));
}
window.addEventListener('hashchange',()=>{if(data){reset();view='board';tab='open';offset=0;scope='public';readRoute();render();window.scrollTo(0,0)}});
function render(){
 syncRoute();
 clock=Date.now();drawHeader();if(view==='audit')drawAudit();if(view!=='board')return;
 $('auditN').textContent='全部 '+data.audit.length+' 条 ↗';
 calendar();watch();
 $('tabs').innerHTML=Object.keys(statuses).filter(k=>k!=='saved'||tab==='saved').map(k=>selectButton(k,statuses[k],inTab(k).length,tab===k&&!picked)).join('');
 const allRows=picked?data.jobs.filter(j=>['soon','open'].includes(state(j))&&eventDay(j)===picked):inTab(tab);
 const extra=allRows.filter(j=>j.extension).length;
 $('scope').innerHTML=[['public','公招与引才',allRows.filter(publicJob).length],['all','全部',allRows.length],['core','专业相关与综合岗',allRows.length-extra],['extra','不限专业拓展岗',extra]].map(([k,n,c])=>'<button data-scope="'+k+'" aria-pressed="'+(scope===k)+'" class="'+(scope===k?'selected':'')+'">'+n+' '+c+'</button>').join('');
 $('scope').hidden=tab==='saved'||!!picked;
 const pool=allRows.filter(j=>scope==='all'||(scope==='public'?publicJob(j):(scope==='extra')===!!j.extension));
 const subset=pool.filter(j=>matches(j,'type')),local=pool.filter(j=>matches(j,'area'));
 $('types').innerHTML=['',...(scope==='public'?types.slice(0,4):types)].map(t=>selectButton(t,t||'全部性质',subset.filter(j=>!t||j.nature===t).length,t===type)).join('');
 $('areas').innerHTML=['',...regions].map(a=>selectButton(a,a||'全部',local.filter(j=>!a||j.regions.includes(a)).length,a===area)).join('');
 const sort=$('order').value,rank=j=>state(j)==='soon'?time(j.start):end(j)||Infinity;
 rows=pool.filter(j=>matches(j)).sort((a,b)=>{
  const nature=types.indexOf(a.nature)-types.indexOf(b.nature);
  const size=(b.people||0)-(a.people||0);
  const dates=(rank(a)-rank(b))*(tab==='closed'?-1:1);
  return (sort==='capacity'?size:sort==='nature'?nature:0)||dates||nature;
 });
 const n=rows.filter(j=>j.people==null).length;
 const sum=rows.reduce((v,j)=>v+(j.people||0),0);
 const note=picked?'该日开报或截止，重置可返回列表':tab==='button'?'仅核对入口，未验证剩余名额':tab==='verify'?'未计入报名中':tab==='saved'?'仅本浏览器可见':'多地岗位只计一次，部分批次限报一岗';
 $('counts').innerHTML='<span>'+esc([picked||statuses[tab],type,area,rows.length+' 岗',sum?'已公布 '+sum+' 人':'',n?n+' 岗未列人数':''].filter(Boolean).join('　'))+'</span><span>'+note+'</span>';
 $('results').innerHTML=rows.length?rows.map(article).join(''):'<div class="empty"><p>'+(tab==='saved'&&!pool.length?'点击岗位旁的书签可收藏岗位。':'当前条件下暂未收录岗位。')+'</p><button class="primary" data-view="'+(type==='公务员与选调'||type==='明确事业编'?'audit':'board')+'">'+(type==='公务员与选调'||type==='明确事业编'?'查看招考公告':'返回报名列表')+'</button></div>';
 const query=$('search').value.trim(),others=query?data.audit.filter(r=>matchAd(r,query)).length:0;
 $('also').hidden=!others;
 $('also').innerHTML=others?'<button id="openMatches">另有 '+others+' 条招考公告，查看报名与变更记录 ↗</button>':'';
 $('export').disabled=!rows.length;
}
function drawRegions(){
 const raw=data.regions||[],key=s=>[s.province,s.city,s.area].join('/'),good=s=>s.status==='栏目可读';
 const isCounty=s=>!['省级','市级','高新区','黄渤海新区','经开区'].includes(s.area);
 const readable=new Set(raw.filter(good).map(key)),evidence=new Set(raw.filter(s=>s.status==='仅聚合检索').map(key));
 const unique=list=>[...new Set(list.map(key))];
 const q=$('place').value.trim(),reg=$('province').value,state=$('readState').value,channel=$('channel').value;
 const counties=raw.filter(isCounty);
 $('areaStats').innerHTML=regions.slice(0,4).map(v=>{
  const all=unique(counties.filter(s=>s.province===v)),n=all.filter(k=>readable.has(k)).length;
  const only=all.filter(k=>!readable.has(k)&&evidence.has(k)).length;
  return '<button data-province="'+v+'" aria-pressed="'+(reg===v)+'"><small>'+v+(v==='上海'?'各区':'区县')+'</small><b>'+n+' <em>/ '+all.length+'</em></b><span>有栏目'+(only?' · 仅单篇 '+only:'')+'</span></button>';
 }).join('');
 const total=unique(counties);
 $('coverageNote').textContent='共排查 '+total.length+' 个区县，'+total.filter(k=>readable.has(k)).length+' 个读到过栏目，'+total.filter(k=>!readable.has(k)&&evidence.has(k)).length+' 个仅有单篇或往期线索。栏目包括市县公示、院校、教育及检察机关等专项，未必覆盖全部招考。';
 const filters=s=>{
  if(reg&&reg!==s.province||channel&&channel!==s.sourceType)return false;
  if(state==='需补查地区'){if(!isCounty(s)||readable.has(key(s)))return false}
  else if(state&&state!==s.status)return false;
  return q.split(/\s+/).every(w=>[s.province,s.city,s.area,s.name,s.sourceType].join('').includes(w));
 };
 const filtered=raw.filter(filters),groups=new Map();
 for(const s of filtered){
  const title=s.province===s.city?s.province:s.province+' · '+s.city;
  if(!groups.has(title))groups.set(title,[]);groups.get(title).push(s);
 }
 $('scanCount').textContent='当前显示 '+filtered.length+' 个入口，涉及 '+unique(filtered.filter(isCounty)).length+' 个区县。省市级和功能区另列，时间为最近一次实查（北京时间）。';
 const cmp=(a,b)=>a.area===b.area?(Number(good(b))-Number(good(a))):a.area==='市级'?-1:b.area==='市级'?1:a.area.localeCompare(b.area,'zh-CN');
 const result=s=>'<div class="siteRow">'+link(s.url,s.area+' · '+s.name)+'<small>'+esc(s.sourceType)+'</small><span class="tag '+(good(s)?'confirm':'review')+'">'+esc(s.status==='仅聚合检索'?'单篇线索':s.status)+'</span><time>'+esc(s.checked)+'</time></div>';
 $('regional').innerHTML=[...groups].sort(([a],[b])=>regions.indexOf(a.slice(0,2))-regions.indexOf(b.slice(0,2))||a.localeCompare(b,'zh-CN')).map(([k,sites])=>{
  const missing=unique(sites.filter(s=>isCounty(s)&&!readable.has(key(s)))).length;
  return '<details '+(q||groups.size===1?'open':'')+'><summary>'+esc(k)+'<small>'+sites.length+' 个入口'+(missing?'　'+missing+' 个区县缺栏目':'')+'</small></summary>'+sites.sort(cmp).map(result).join('')+'</details>'
 }).join('')||'<div class="empty">没有匹配的入口</div>';
}
$('place').oninput=drawRegions;$('province').onchange=drawRegions;$('readState').onchange=drawRegions;$('channel').onchange=drawRegions;
$('resetPlaces').onclick=()=>{$('channel').value=$('place').value=$('province').value=$('readState').value='';drawRegions()};
$('areaStats').onclick=e=>{const b=e.target.closest('[data-province]');if(!b)return;$('province').value=b.dataset.province===$('province').value?'':b.dataset.province;$('place').value='';drawRegions()};
function drawInfo(){
 drawRegions();
 drawAudit();
 $('sourceItems').innerHTML=[...new Set(data.sources.map(s=>s.region))].map(r=>'<section><h3>'+esc(r)+'</h3>'+data.sources.filter(s=>s.region===r).map(s=>link(s.url,s.name)).join('')+'</section>').join('');
}
function show(j){
 const modal=$('details');
 dialogJob=j?.id||null;
 if(!j){
  $('modalTag').textContent='使用说明';
  $('content').innerHTML='<h2>报名信息与隐私</h2><p>本页仅收录已核对的部分招聘信息。“报名中”要求有明确截止日期。仅见投递按钮的职位单独列出，超过一天未核验自动转到待核实。公告未注明具体时刻时，截止日当天请尽早核实。</p><p>事业单位待核表示公开材料不足以确认编制。专业要求只列部分相关项，完整资格、限报、资格复审和缴费时间以原文及附件为准。</p><p>本站不提供报名或简历上传，不接入访问统计。搜索词不写入网址；书签仅存于本机浏览器。前往第三方报名页面后适用该站政策。</p><p>本页由 GitHub Pages 托管。'+link('https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages','托管说明')+'</p>';
 }else{
  $('modalTag').textContent=statuses[state(j)]+'　'+j.nature;
  const dates=[j.start||'起始时间见公告',j.end?displayEnd(j)+(j.end.length===10?'（未注明时刻）':''):'未注明截止日'].join(' 至 ');
  const pairs=[['工作地点',j.city],['招聘计划',j.degree+'，'+(j.people?j.people+' 人':'人数未列')],['报名时间',dates],['专业要求',j.major],['其他条件',j.rule],['报考提示',j.batch],['性质依据',j.basis],['最近核验',j.checked+'（北京时间）']];
  $('content').innerHTML='<h2>'+esc(j.title)+(j.code?'　'+esc(j.code):'')+'</h2><p>'+esc(j.org)+'</p><dl>'+pairs.filter(([,v])=>v).map(([t,v])=>'<dt>'+t+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl><div class="actions">'+(j.apply&&state(j)!=='closed'?link(j.apply,j.apply===j.source?'官方岗位页':j.applyLabel||'报名入口',true):'')+((j.apply!==j.source||state(j)==='closed')?link(j.source,'官方原文',!j.apply):'')+link(j.sheet,'岗位表')+mark(j)+'</div>';
 }
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function reset(){scope='all';area=type=picked='';$('field').value=$('search').value='';$('order').value='time'}
function go(v,k='open'){if(!data)return;view=v;if(v!=='audit')topic='all';tab=k;offset=0;reset();if(v==='board'&&k==='open')scope='public';render();window.scrollTo(0,0)}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.notice){openAudit('all',b.dataset.notice);return}
 if(b.dataset.topic){openAudit(b.dataset.topic);return}
 if(b.id==='openMatches'){openAudit('all',$('search').value);return}
 if(!data)return;
 if(b.dataset.scope){scope=b.dataset.scope;type=area='';$('search').value=$('field').value='';render();return}
 if(b.dataset.view==='audit'){openAudit('all');return}
 if(b.dataset.view){go(b.dataset.view);return}
 if(b.dataset.job){show(data.jobs.find(j=>j.id===b.dataset.job));return}
 if(b.id==='dismiss'){$('details').close();return}
 if(b.id==='privacy'){show(null);return}
 if(b.id==='favorites'){go('board',tab==='saved'&&view==='board'?'open':'saved');return}
 if(b.dataset.save){
  const id=b.dataset.save;
  if(favorites.has(id))favorites.delete(id);else favorites.add(id);
  try{localStorage.setItem(storeKey,JSON.stringify([...favorites]))}catch{}
  render();if($('details').open)show(data.jobs.find(j=>j.id===id));return;
 }
 if(b.id==='reset'){offset=0;reset();if(tab==='open'||tab==='soon')scope='public';render();return}
 if(b.id==='urgent'){go('board','verify');return}
 if(b.id==='nextDates'||b.id==='prevDates'){offset+=b.id==='nextDates'?10:-10;picked='';render();return}
 if(b.dataset.day){const current=picked;reset();picked=current===b.dataset.day?'':b.dataset.day;tab='open';render();return}
 const k=b.dataset.val;if(k===undefined)return;
 switch(b.parentElement.id){
  case 'types':if(k&&types.indexOf(k)>=4&&scope==='public')scope='all';type=type===k?'':k;break;
  case 'areas':area=area===k?'':k;break;
  case 'tabs':{const prior=scope;tab=k;reset();if(prior==='public'&&['open','soon','verify'].includes(k))scope='public';break}
 }
 render();
});
$('details').onclick=e=>{if(e.target===$('details')){const r=e.target.getBoundingClientRect();if(e.clientY<r.top||e.clientX<r.left||e.clientY>r.bottom||e.clientX>r.right)e.target.close()}};
$('search').oninput=render;$('field').onchange=render;$('order').onchange=render;
$('export').onclick=()=>{
 const fields=[['报名状态','招录性质','岗位方向','单位','岗位名称','编号','区域','地点','计划人数','学历','专业要求','其他条件','报考提示','身份依据','开始','截止','官方原文','岗位表','报名链接','核验时间'],...rows.map(j=>[statuses[state(j)],j.nature,j.field,j.org,j.title,j.code,j.regions.join('、'),j.city,j.people,j.degree,j.major,j.rule,j.batch,j.basis,j.start,j.end,j.source,j.sheet,j.apply,j.checked])];
 const quote=v=>{let t=String(v??'');if(/^\s*[=+@-]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'};
 const blob=new Blob(['\ufeff'+fields.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='招录日历-'+date(clock)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200);
};
async function load(){
 try{
  const res=await fetch('positions.json',{cache:'no-cache',credentials:'omit'});
  if(!res.ok)throw Error('data');
  const latest=await res.json();
  if(latest.updated===data?.updated){$('fatal').hidden=true;return}
  const firstLoad=!data;
  data=latest;
  const v=$('field').value;
  $('field').innerHTML='<option value="">全部岗位方向</option>'+[...new Set(data.jobs.map(j=>j.field))].sort((a,b)=>a.localeCompare(b,'zh-CN')).map(f=>'<option>'+esc(f)+'</option>').join('');
  $('field').value=v;
  if($('fatal').hidden===false&&!inTab('open').length&&inTab('button').length)tab='button';
  if(firstLoad)readRoute();
  drawInfo();render();$('fatal').hidden=true;$('app').hidden=false;
  if(dialogJob&&$('details').open)show(data.jobs.find(j=>j.id===dialogJob));
 }catch(err){$('fatal').hidden=false;$('fatal').textContent=data?'更新失败，当前显示上次读取的数据。':'暂时无法读取岗位目录，请稍后刷新。'}
}
function tick(){
 if(!data)return;
 const key=()=>date(clock)+String(clock-time(data.updated)>=DAY)+data.jobs.map(state).join();
 const old=key();clock=Date.now();
 if(old!==key()||view==='board'&&data.audit.some(r=>Math.abs(time(r.start)-clock)<60000||Math.abs(end(r)-clock)<60000)||view==='audit'&&$('auditItems').dataset.minute!==String(Math.floor(clock/60000))){picked='';render();if(dialogJob&&$('details').open)show(data.jobs.find(j=>j.id===dialogJob))}
}
load();setInterval(tick,30000);setInterval(()=>{if(!document.hidden)load()},600000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();load()}});

