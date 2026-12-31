'use strict';
const $=id=>document.getElementById(id), DAY=86400000;
const statuses={open:'报名中',button:'官网可投',soon:'即将报名',verify:'待核实',closed:'已截止',saved:'我的收藏'};
const types=['公务员与选调','明确事业编','事业单位待核','编外与备案制','国央企','其他企业'];
const typeCodes=['civil','staff','pending','contract','state','company'];
const regions=['山东','江苏','浙江','上海','河北','河南','安徽'];
const titles={board:'近期报名',audit:'公招核验记录',sources:'官方招聘入口'};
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
 $('summary').textContent=({board:'报名中 '+o.length+' 岗，明确事业编 '+count+' 岗，编制待核 '+maybe+' 岗。',audit:'单独列出已截止批次、特殊限制与招录性质的核验依据。公告中的总人数不计入岗位目录。',sources:'按地区浏览招聘栏目。部分网站需使用电脑访问或查看公告附件。'})[view];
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
  const ends=inTab('open').filter(j=>j.end.slice(0,10)===day).length;
  const el=starts||ends?'button':'div';
  html+='<'+el+' class="slot '+(day===today?'today ':'')+(day===picked?'active':'')+'" data-day="'+day+'" '+(el==='button'?'aria-pressed="'+(day===picked)+'"':'')+'><span class="day"><strong>'+key+'</strong><span class="dow">'+(day===today?'今天':'周'+'日一二三四五六'[new Date(day).getUTCDay()])+'</span></span>'+(ends?'<b class="until">'+ends+' 岗截止</b>':'')+(starts?'<b class="begin">'+starts+' 岗开报</b>':'')+'</'+el+'>';
 }
 $('calendar').innerHTML=html;
 const urgent=inTab('verify').filter(j=>j.end&&j.end.slice(0,10)===today),late=clock-time(data.updated)>=DAY;
 $('warning').hidden=!urgent.length&&!late;
 $('warning').innerHTML=late?'最近一次采集已超过 24 小时。报名时间按上次公告推算，请复核官方页面。':urgent.length?'<button id="urgent">'+urgent.length+' 个待核实岗位今天截止</button>，未计入报名中。':'';
}
function eventDay(j){return (state(j)==='soon'?j.start:j.end)?.slice(0,10)}
function matches(j,skip=''){
 if(skip!=='area'&&area&&!j.regions.includes(area))return false;
 if(skip!=='type'&&type&&type!==j.nature)return false;
 if($('field').value&&$('field').value!==j.field)return false;
 const haystack=[j.title,j.org,j.city,j.regions.join(' '),j.nature,j.field,j.degree,j.major,j.rule,j.code,j.batch].join(' ').toLowerCase();
 return $('search').value.toLowerCase().trim().split(/\s+/).every(w=>haystack.includes(w));
}
function timing(j){
 const k=state(j),s=short(j.start),e=short(j.end),h=clock-time(j.checked);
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
function readRoute(){
 const [section,code]=location.hash.slice(1).split('/');
 if(!section)return;
 if($('details').open)$('details').close();
 reset();offset=0;
 view=['sources','audit'].includes(section)?section:'board';
 tab=['open','soon','button','verify','closed'].includes(section)?section:'open';
 if(view==='board')type=types[typeCodes.indexOf(code)]||'';
}
function syncRoute(){
 const list=tab==='saved'||picked?'open':tab;
 const category=type&&tab!=='saved'&&!picked?'/'+typeCodes[types.indexOf(type)]:'';
 const target=view!=='board'?view:list==='open'&&!category?'':list+category;
 if(location.hash.slice(1)!==target)history.replaceState(null,'',location.pathname+location.search+(target?'#'+target:''));
}
window.addEventListener('hashchange',()=>{if(data){reset();view='board';tab='open';offset=0;readRoute();render();window.scrollTo(0,0)}});
function render(){
 syncRoute();
 clock=Date.now();drawHeader();if(view!=='board')return;
 calendar();
 $('tabs').innerHTML=Object.keys(statuses).filter(k=>k!=='saved'||tab==='saved').map(k=>selectButton(k,statuses[k],inTab(k).length,tab===k&&!picked)).join('');
 const pool=picked?data.jobs.filter(j=>['soon','open'].includes(state(j))&&eventDay(j)===picked):inTab(tab);
 const subset=pool.filter(j=>matches(j,'type')),local=pool.filter(j=>matches(j,'area'));
 $('types').innerHTML=['',...types].map(t=>selectButton(t,t||'全部性质',subset.filter(j=>!t||j.nature===t).length,t===type)).join('');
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
 $('results').innerHTML=rows.length?rows.map(article).join(''):'<div class="empty"><p>'+(tab==='saved'&&!pool.length?'点击岗位旁的书签可收藏岗位。':'当前条件下暂未收录岗位。')+'</p><button class="primary" data-view="'+(type==='公务员与选调'||type==='明确事业编'?'audit':'board')+'">'+(type==='公务员与选调'||type==='明确事业编'?'查看公招核验':'返回报名列表')+'</button></div>';
 $('export').disabled=!rows.length;
}
function drawInfo(){
 $('auditItems').innerHTML=data.audit.map(r=>'<article class="record"><span class="tag '+(r.status==='已截止'?'other':'review')+'">'+esc(r.status)+'</span><div><h3>'+esc(r.title)+'</h3><p>'+esc(r.reason)+'</p></div>'+link(r.source,'官方原文')+'</article>').join('');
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
  const dates=[j.start||'起始时间见公告',j.end?j.end+(j.end.length===10?'（未注明时刻）':''):'未注明截止日'].join(' 至 ');
  const pairs=[['工作地点',j.city],['招聘计划',j.degree+'，'+(j.people?j.people+' 人':'人数未列')],['报名时间',dates],['专业要求',j.major],['其他条件',j.rule],['报考提示',j.batch],['性质依据',j.basis],['最近核验',j.checked+'（北京时间）']];
  $('content').innerHTML='<h2>'+esc(j.title)+(j.code?'　'+esc(j.code):'')+'</h2><p>'+esc(j.org)+'</p><dl>'+pairs.filter(([,v])=>v).map(([t,v])=>'<dt>'+t+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl><div class="actions">'+(j.apply&&state(j)!=='closed'?link(j.apply,j.apply===j.source?'官方岗位页':j.applyLabel||'报名入口',true):'')+((j.apply!==j.source||state(j)==='closed')?link(j.source,'官方原文',!j.apply):'')+link(j.sheet,'岗位表')+mark(j)+'</div>';
 }
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function reset(){area=type=picked='';$('field').value=$('search').value='';$('order').value='time'}
function go(v,k='open'){if(!data)return;view=v;tab=k;offset=0;reset();render();window.scrollTo(0,0)}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.view){go(b.dataset.view);return}
 if(b.dataset.job){show(data.jobs.find(j=>j.id===b.dataset.job));return}
 if(b.id==='dismiss'){$('details').close();return}
 if(b.id==='privacy'){show(null);return}
 if(!data)return;
 if(b.id==='favorites'){go('board',tab==='saved'&&view==='board'?'open':'saved');return}
 if(b.dataset.save){
  const id=b.dataset.save;
  if(favorites.has(id))favorites.delete(id);else favorites.add(id);
  try{localStorage.setItem(storeKey,JSON.stringify([...favorites]))}catch{}
  render();if($('details').open)show(data.jobs.find(j=>j.id===id));return;
 }
 if(b.id==='reset'){offset=0;reset();render();return}
 if(b.id==='urgent'){go('board','verify');return}
 if(b.id==='nextDates'||b.id==='prevDates'){offset+=b.id==='nextDates'?10:-10;picked='';render();return}
 if(b.dataset.day){const current=picked;reset();picked=current===b.dataset.day?'':b.dataset.day;tab='open';render();return}
 const k=b.dataset.val;if(k===undefined)return;
 switch(b.parentElement.id){
  case 'types':type=type===k?'':k;break;
  case 'areas':area=area===k?'':k;break;
  case 'tabs':tab=k;reset();break;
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
 if(old!==key()){picked='';render();if(dialogJob&&$('details').open)show(data.jobs.find(j=>j.id===dialogJob))}
}
load();setInterval(tick,30000);setInterval(()=>{if(!document.hidden)load()},600000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();load()}});

