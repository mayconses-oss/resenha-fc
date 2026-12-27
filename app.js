// Resenha FC — standalone (Supabase quando configurado, localStorage como fallback)
const BRL=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const todayStr=()=>new Date().toISOString().slice(0,10);
const uid=()=>Math.random().toString(36).slice(2)+Date.now().toString(36);
const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
let state={teamSize:5,players:[],queue:[],current:null,score:{a:0,b:0},goals:[],matches:[],transactions:[],payValue:20,pendingEnd:false};
let sb=null, shared=false;
function cfg(){try{return window.RESENHA_CONFIG||{}}catch(e){return{}}}
function initSupabase(){const c=cfg(); if(c.SUPABASE_URL&&c.SUPABASE_ANON_KEY&&!String(c.SUPABASE_URL).includes('SEU_')&&window.supabase){try{sb=window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY);shared=true;}catch(e){sb=null;}} const n=document.getElementById('modeNotice'); if(shared){n.className='notice ok';n.textContent='Modo compartilhado ativo — todos os ADMs no mesmo link veem os mesmos dados.';} }
function saveLocal(){localStorage.setItem('resenha-fc-v1',JSON.stringify(state));}
async function save(){ saveLocal(); if(!shared||!sb) return; try{ await sb.from('app_state').upsert({id:1,data:state,updated_at:new Date().toISOString()}); }catch(e){console.warn('Supabase save',e);} }
async function load(){ const raw=localStorage.getItem('resenha-fc-v1'); if(raw){try{state={...state,...JSON.parse(raw)};}catch(e){}} normalizeQueue(); if(shared&&sb){ try{ const {data}=await sb.from('app_state').select('data').eq('id',1).single(); if(data&&data.data){ state={...state,...data.data}; normalizeQueue(); } sb.channel('resenha').on('postgres_changes',{event:'*',schema:'public',table:'app_state'},p=>{ if(p.new&&p.new.data){state={...state,...p.new.data}; normalizeQueue(); saveLocal(); render();}}).subscribe(); }catch(e){console.warn('Supabase load',e);} } }
// ---------- números persistentes de time ----------
// Cada time do sorteio ganha um número fixo (1,2,3...) que viaja com ele
// pela rotação — sem isso, o desafiante (ex-Time 3) virava "Time 2" na tela.
function normalizeQueue(){
  if(!Array.isArray(state.queue)) state.queue=[];
  state.queue=state.queue.map((t,i)=>{
    if(Array.isArray(t)) return {num:i+1,players:t};
    if(t&&Array.isArray(t.players)) return {num:t.num||i+1,players:t.players};
    return {num:i+1,players:[]};
  });
}
function nextTeamNum(){ return state.queue.reduce((m,t)=>Math.max(m,t.num||0),0)+1; }
function teamNum(t){ return t&&t.num? t.num : 0; }
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function teamSizes(n,N){ if(n<=0)return[]; if(n<=N)return[n]; if(n<2*N){const a=Math.ceil(n/2),b=n-a;return[a,b];} const full=Math.floor(n/N),r=n%N; const s=Array(full).fill(N); if(r)s.push(r); return s; }
function doDraw(){
  const conf=state.players.filter(p=>p.confirmed); const N=state.teamSize;
  if(conf.length<2){alert('Confirme pelo menos 2 jogadores.');return;}
  const sizes=teamSizes(conf.length,N); const teams=sizes.map(()=>[]);
  const adms=shuffle(conf.filter(p=>p.isAdm)), rest=shuffle(conf.filter(p=>!p.isAdm));
  // ADM: 1 por time em campo; sobrando vai para times de espera; com 2 times divide entre eles
  if(sizes.length>=3){ teams[0].push(adms[0]); if(adms[1])teams[1].push(adms[1]); let idx=2; for(let k=2;k<adms.length;k++){ teams[idx% sizes.length===0?2:idx] && teams[Math.min(2+(k-2),sizes.length-1)].push(adms[k]); } }
  else { adms.forEach((a,i)=>teams[i%2].push(a)); }
  // Preenche o restante em snake, respeitando a capacidade de cada time
  let order=[...teams.keys()]; let dir=1, pos=0, placed=0;
  const snakeOrder=()=>{const o=[];for(let r=0;r<Math.max(...sizes);r++){const seq=dir>0?order:[...order].reverse();seq.forEach(t=>o.push(t));dir*=-1;}return o;};
  const seq=snakeOrder(); let ri=0;
  for(const t of seq){ while(teams[t].length<sizes[t] && ri<rest.length){ teams[t].push(rest[ri++]); } }
  // Se ainda faltar (ADM a mais que capacidade), completa com o resto na ordem
  teams.forEach((t,i)=>{while(t.length<sizes[i]&&ri<rest.length)t.push(rest[ri++]);});
  state.queue=teams.map((players,i)=>({num:i+1,players})); state.current=teams.length>=2?[0,1]:null; state.score={a:0,b:0}; state.goals=[];
  save(); render();
}
function fillSobra(loser){
  // loser: array de jogadores, na ordem da lista do time. Completa a última equipe incompleta, o resto forma nova(s) com o próximo número livre.
  let rest=[...loser]; const q=state.queue;
  while(rest.length){
    const last=q[q.length-1];
    if(last && last.players.length<state.teamSize){ const need=state.teamSize-last.players.length; const take=rest.splice(0,need); last.players.push(...take); }
    else { q.push({num:nextTeamNum(),players:rest.splice(0,state.teamSize)}); }
  }
}
function endMatch(keepIdx){
  if(!state.current) return;
  state.pendingEnd=false;
  const [ai,bi]=state.current; const a=state.queue[ai], b=state.queue[bi];
  if(state.score.a===state.score.b){ const keep=keepIdx!=null?keepIdx:(confirm('Empate. Clique OK para manter o Time '+(a.num)+' em campo, ou Cancelar para manter o Time '+(b.num)+'.')?ai:bi); const winner=keep===ai?a:b, loser=keep===ai?b:a; recordMatch(a,b,winner.num); state.queue.splice(Math.max(ai,bi),1); state.queue.splice(Math.min(ai,bi),1); state.queue.unshift(winner); fillSobra(loser.players); }
  else { const win=state.score.a>state.score.b?ai:bi, lose=win===ai?bi:ai; const winner=state.queue[win], loser=state.queue[lose]; recordMatch(a,b,winner.num); state.queue.splice(Math.max(ai,bi),1); state.queue.splice(Math.min(ai,bi),1); state.queue.unshift(winner); fillSobra(loser.players); }
  state.current=state.queue.length>=2 && state.queue[0].players.length===state.teamSize && state.queue[1].players.length===state.teamSize ? [0,1] : (state.queue.length>=2?[0,1]:null);
  state.score={a:0,b:0}; state.goals=[]; save(); render();
}
function recordMatch(a,b,winNum){ const m={id:uid(),date:todayStr(),na:a.num,nb:b.num,winnerNum:winNum,a:a.players.map(p=>p.name),b:b.players.map(p=>p.name),sa:state.score.a,sb:state.score.b,goals:[...state.goals]}; state.matches.unshift(m); }
function addGoal(playerId,own){
  if(!state.current)return; const [ai,bi]=state.current; const p=state.players.find(x=>x.id===playerId); if(!p)return;
  const inA=state.queue[ai].players.some(x=>x.id===playerId);
  if(own){ if(inA)state.score.b++; else state.score.a++; state.goals.push({name:p.name+' (contra)',date:todayStr(),own:true}); }
  else { if(inA)state.score.a++; else state.score.b++; state.goals.push({name:p.name,date:todayStr(),own:false}); }
  save(); render();
}
// ---------- helpers de apresentação (só visual, sem mudar a lógica) ----------
function teamNames(team){return (team||[]).map(p=>p.name);}
function sameRoster(a,b){return [...a].sort().join('|')=== [...b].sort().join('|');}
function teamWins(team){ // vitórias pelo número persistente do time; sem ele, cai para a escalação exata (dados antigos)
  if(!team||!team.players) return 0;
  if(state.matches.some(m=>m.winnerNum!=null)) return state.matches.filter(m=>m.winnerNum===team.num).length;
  const names=teamNames(team.players); if(!names.length) return 0;
  return state.matches.filter(m=> (m.sa>m.sb && sameRoster(m.a,names)) || (m.sb>m.sa && sameRoster(m.b,names))).length;
}
function teamSum(team){ return (team.players||[]).reduce((s,p)=>s+(+p.skill||0),0); }
function teamAvg(team){ const n=(team.players||[]).length; return n? teamSum(team)/n : 0; }
function gameNumber(){ return state.matches.length+1; }
const TEAM_COLORS=['#34d399','#f0c94e','#fb923c','#38bdf8','#f472b6','#c4b5fd'];
function teamColor(team){ return TEAM_COLORS[((team.num||1)-1)%TEAM_COLORS.length]; }
function teamLabel(team){ const n=(team.players||[]).length, sobra=n<state.teamSize; return `Time ${team.num}${sobra?` (${n} jogador${n===1?'':'es'} — sobra)`:''}`; }
function nextLineHtml(){
  const q=state.queue; if(q.length<=2) return '';
  const next=teamLabel(q[2]);
  const waiting=q.slice(3).map(t=>teamLabel(t));
  return `<p class="nextLine">Próximo: <b>${next}</b>${waiting.length?` • Esperando: ${waiting.join(', ')}`:''}</p>`;
}
// ---------- render ----------
const $=id=>document.getElementById(id);
function render(){
  normalizeQueue();
  // size
  $('sizeRow').innerHTML=[4,5,6,7,8,9,10].map(n=>`<button class="sizebtn ${state.teamSize===n?'active':''}" data-n="${n}">${n}</button>`).join('');
  document.querySelectorAll('.sizebtn').forEach(b=>b.onclick=()=>{state.teamSize=+b.dataset.n;save();render();});
  const conf=state.players.filter(p=>p.confirmed).length;
  const sizes=teamSizes(conf,state.teamSize);
  $('preview').textContent=conf?`Prévia: ${sizes.join(' + ')}  (${conf} confirmados)`:'Confirme jogadores para ver a prévia.';
  $('admCount').textContent=`ADMs marcados: ${state.players.filter(p=>p.isAdm).length}`;
  $('plantelCount').textContent=`${conf} de ${state.players.length} confirmados`;
  // match — layout da versão original: cartão de placar + cartão "QUEM FEZ GOL?"
  const ma=$('matchArea');
  if(state.current){ const [ai,bi]=state.current; const A=state.queue[ai]||{num:0,players:[]},B=state.queue[bi]||{num:0,players:[]};
    const tied=state.score.a===state.score.b;
    const goalGroup=(label,team,goals,side,cls)=>{
      return `<div class="goalTeamHead ${cls}"><b>${label}</b><span>${goals} gol${goals===1?'':'s'}</span></div>`
        + (team.players.map(p=>`<div class="goalRow"><span class="goalName">${p.name}${p.isAdm?' <span class="badge">ADM</span>':''}</span><span class="goalBtns"><button class="goalBtn" onclick="window.__goal('${p.id}',false)">+ Gol</button><button class="contraBtn" onclick="window.__goal('${p.id}',true)">Contra</button></span></div>`).join('')||'<p class="muted">Sem jogadores.</p>');
    };
    ma.innerHTML=`
    <div class="matchTop">
      <div class="jogoLabel">JOGO ${gameNumber()} • EM CAMPO</div>
      <div class="scoreBig">
        <div class="sb-team t1"><b>Time ${A.num}</b><span class="wins">${teamWins(A)} vitória${teamWins(A)===1?'':'s'}</span></div>
        <div class="sb-mid"><span class="sb-num">${state.score.a}</span><span class="sb-x">×</span><span class="sb-num">${state.score.b}</span></div>
        <div class="sb-team t2"><b>Time ${B.num}</b><span class="wins">${teamWins(B)} vitória${teamWins(B)===1?'':'s'}</span></div>
      </div>
      ${nextLineHtml()}
      ${state.pendingEnd&&tied?`<div class="drawBox"><p>Empate — quem fica em campo?</p><div class="keepBtns"><button class="keep1" onclick="window.__keepDraw(${ai})">Time ${A.num} fica</button><button class="keep2" onclick="window.__keepDraw(${bi})">Time ${B.num} fica</button></div><button class="cancelDraw" onclick="window.__cancelDraw()">Continuar jogando</button></div>`:''}
    </div>
    <div class="card goalsCard"><h2 class="goalsTitle">QUEM FEZ GOL?</h2>
      ${goalGroup('Time '+A.num,A,state.score.a,'a','t1')}
      ${goalGroup('Time '+B.num,B,state.score.b,'b','t2')}
    </div>`;
    const sobra=state.queue.find(t=>t.players.length<state.teamSize);
    $('endPreview').textContent=sobra?`Ao encerrar, o perdedor completa a sobra (${sobra.players.length}/${state.teamSize}) e o resto forma o próximo time.`:'Ao encerrar, o perdedor vai para o fim da fila.';
  } else { ma.innerHTML='<p class="muted">Sorteie os times para começar.</p>'; $('endPreview').textContent=''; }
  $('endMatchBtn').disabled=!state.current;
  // barra inferior: confirmados + prévia + selo no Pagamentos
  $('drawBarCount').textContent=`${conf} confirmado${conf===1?'':'s'}`;
  $('drawBarSizes').textContent=conf?`${sizes.join(' + ')} • ${state.players.length-conf} fora`:'Confirme jogadores para sortear.';
  const pb=$('payBadge'); pb.textContent=conf; pb.style.display=conf?'flex':'none';
  $('queueArea').innerHTML=state.queue.length? state.queue.map((t,i)=>{
    const isCur=state.current&&state.current.includes(i);
    const isNext=!isCur&&i===2;
    const isSobra=t.players.length<state.teamSize;
    const status=isCur?'Em campo':isSobra?'Sobra':isNext?'Próximo':'Esperando';
    const n=t.players.length, wins=teamWins(t);
    return `<div class="teamCardOrig" style="--tc:${teamColor(t)}"><div class="tcHead"><b>Time ${t.num}</b><span class="tcBadge">${status}</span></div><p class="tcSum">${n} jogador${n===1?'':'es'} • soma ${teamSum(t)} • média ${teamAvg(t).toFixed(1)} • ${wins} vitória${wins===1?'':'s'}</p>${t.players.map(p=>`<div class="tcPlayer"><span>${p.name}${p.isAdm?' <span class="badge">ADM</span>':''}</span><span class="stars">${'★'.repeat(p.skill)}${'☆'.repeat(5-p.skill)}</span></div>`).join('')||'—'}</div>`;
  }).join(''):'<p class="muted">Nenhum time na fila.</p>';
  // Resultados de hoje (na tela Sorteio, como na versão original)
  const today=state.matches.filter(m=>m.date===todayStr());
  $('todayResults').innerHTML=today.length?today.map(m=>`<div class="player"><div>Time ${m.na??'?'} <b>${m.sa} × ${m.sb}</b> Time ${m.nb??'?'}<br><span class="muted">${m.goals.map(g=>g.name).join(', ')||'Sem gols'}</span></div></div>`).join(''):'<p class="muted">Nenhum jogo encerrado hoje ainda.</p>';
  // plantel alphabetical
  const sorted=[...state.players].sort((a,b)=>norm(a.name).localeCompare(norm(b.name)));
  $('plantelList').innerHTML=sorted.map(p=>`<div class="player"><div><b>${p.name}</b>${p.isAdm?' <span class="badge">ADM</span>':''}<br><span class="stars">${'★'.repeat(p.skill)}${'☆'.repeat(5-p.skill)}</span> <span class="tag">${p.confirmed?'Confirmado':'Ausente'} • ${p.paid?p.method||'Pago':'Não pagou'}</span></div><div class="row"><button class="small ${p.confirmed?'':'ghost'}" onclick="window.__toggleConfirm('${p.id}')">${p.confirmed?'Confirmado':'Confirmar'}</button><button class="small ghost" onclick="window.__toggleAdm('${p.id}')">ADM</button><button class="small ghost" onclick="window.__editPlayer('${p.id}')">Editar</button><button class="small danger" onclick="window.__delPlayer('${p.id}')">Excluir</button></div></div>`).join('')||'<p class="muted">Plantel vazio — adicione jogadores.</p>';
  renderTop(); renderPay(); renderTx();
}
function renderTop(){
  const range=document.querySelector('.rangeBtn.active')?.dataset.range||'all';
  const now=new Date(), ym=now.toISOString().slice(0,7), td=todayStr();
  const counts={}; state.matches.forEach(m=>m.goals.filter(g=>!g.own).forEach(g=>{ if(range==='today'&&m.date!==td)return; if(range==='month'&&!m.date.startsWith(ym))return; counts[g.name]=(counts[g.name]||0)+1; }));
  const list=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  $('topList').innerHTML=list.length?list.map(([n,c],i)=>`<div class="player"><span>${i<3?['🥇','🥈','🥉'][i]:''} ${n}</span><b>${c} gol${c>1?'s':''}</b></div>`).join(''):'<p class="muted">Sem gols registrados neste período.</p>';
  $('resultsList').innerHTML=state.matches.slice(0,20).map(m=>`<div class="player"><div>Time ${m.na??'?'} × Time ${m.nb??'?'} — <b>${m.sa} × ${m.sb}</b><br><span class="muted">${m.date} • ${m.goals.map(g=>g.name).join(', ')||'Sem gols'}</span></div><button class="small danger" onclick="window.__delMatch('${m.id}')">Excluir</button></div>`).join('')||'<p class="muted">Nenhum resultado ainda.</p>';
}
function totals(){let inn=0,out=0;state.transactions.forEach(t=>{if(t.type==='entrada')inn+=+t.value||0;else out+=+t.value||0;});return{inn,out,bal:inn-out};}
function renderPay(){
  const t=totals(); $('balance').textContent=BRL(t.bal); $('inTotal').textContent=BRL(t.inn); $('outTotal').textContent=BRL(t.out);
  const by={}; state.transactions.filter(x=>x.type==='entrada').forEach(x=>{by[x.method||'Sem forma']=(by[x.method||'Sem forma']||0)+ +x.value;});
  $('byMethod').textContent=Object.entries(by).map(([k,v])=>`${k}: ${BRL(v)}`).join(' • ')||'—';
  const paid=state.players.filter(p=>p.paid), conf=state.players.filter(p=>p.confirmed);
  $('payTotals').textContent=`${paid.length} pagaram • ${conf.filter(p=>!p.paid).length} confirmados ainda não pagaram • Total arrecadado (pagamentos): ${BRL(paid.reduce((s,p)=>s+(+p.payValue||state.payValue),0))}`;
  $('payList').innerHTML=[...state.players].sort((a,b)=>norm(a.name).localeCompare(norm(b.name))).map(p=>`<div class="player"><div><b>${p.name}</b><br><span class="tag">${p.paid?`Pago — ${p.method||'Sem forma'} — ${BRL(+p.payValue||state.payValue)}`:'Não pagou'}</span></div><div class="row">${p.paid?`<button class="small ghost" onclick="window.__setMethod('${p.id}','Pix')">Pix</button><button class="small ghost" onclick="window.__setMethod('${p.id}','Dinheiro')">Dinheiro</button><button class="small ghost" onclick="window.__setMethod('${p.id}','Cartão')">Cartão</button><button class="small danger" onclick="window.__unpay('${p.id}')">Desmarcar</button>`:`<button class="small" onclick="window.__setMethod('${p.id}','Pix')">Pix</button><button class="small" onclick="window.__setMethod('${p.id}','Dinheiro')">Dinheiro</button><button class="small" onclick="window.__setMethod('${p.id}','Cartão')">Cartão</button>`}</div></div>`).join('')||'<p class="muted">Sem jogadores.</p>';
}
function renderTx(){
  const per=$('filterPeriod').value, kind=$('filterKind').value, q=norm($('filterSearch').value);
  const now=new Date(), ym=now.toISOString().slice(0,7), last=new Date(now.getFullYear(),now.getMonth()-1,1).toISOString().slice(0,7);
  let list=[...state.transactions].sort((a,b)=>b.date.localeCompare(a.date));
  list=list.filter(t=>{ if(kind!=='all'&&t.type!==kind)return false; if(per==='month'&&!t.date.startsWith(ym))return false; if(per==='last'&&!t.date.startsWith(last))return false; if(per==='30'&&new Date(t.date)<new Date(Date.now()-30*864e5))return false; if(q&&!norm(t.desc).includes(q)&&!norm(t.method||'').includes(q))return false; return true;});
  // agrupado por dia
  let html='', cur='';
  list.forEach(t=>{ if(t.date!==cur){cur=t.date; const day=list.filter(x=>x.date===cur); const inn=day.filter(x=>x.type==='entrada').reduce((s,x)=>s+ +x.value,0), out=day.filter(x=>x.type==='saida').reduce((s,x)=>s+ +x.value,0); html+=`<h3 style="color:var(--gold2);margin:14px 0 4px">${cur} — Entradas ${BRL(inn)} • Saídas ${BRL(out)} • Dia ${BRL(inn-out)}</h3>`; }
    html+=`<div class="player"><div>${t.type==='entrada'?'🟢':'🔴'} <b>${t.desc}</b><br><span class="muted">${t.method||''} • ${t.date}</span></div><div class="row"><b>${t.type==='entrada'?'+':'−'} ${BRL(+t.value)}</b><button class="small ghost" onclick="window.__editTx('${t.id}')">Editar</button><button class="small danger" onclick="window.__delTx('${t.id}')">Excluir</button></div></div>`;});
  $('txList').innerHTML=html||'<p class="muted">Sem lançamentos neste filtro.</p>';
}
function payReport(){
  const paid=state.players.filter(p=>p.paid), unpaid=state.players.filter(p=>p.confirmed&&!p.paid);
  const by={}; paid.forEach(p=>{by[p.method||'Sem forma']=(by[p.method||'Sem forma']||0)+(+p.payValue||state.payValue);});
  const total=paid.reduce((s,p)=>s+(+p.payValue||state.payValue),0);
  return `*RESENHA FC — Pagamentos ${todayStr()}*\n\n*Pagaram:*\n${paid.map(p=>`✅ ${p.name} — ${p.method||'Sem forma'} — ${BRL(+p.payValue||state.payValue)}`).join('\n')||'Ninguém ainda'}\n\n*Não pagaram:*\n${unpaid.map(p=>`❌ ${p.name}`).join('\n')||'Todos pagaram'}\n\n${Object.entries(by).map(([k,v])=>`${k==='Pix'?'💳':k==='Dinheiro'?'💵':k==='Cartão'?'💳':'•'} ${k}: *${BRL(v)}*`).join('\n')}\n*Total arrecadado: ${BRL(total)}*\n*Faltam: ${BRL(unpaid.reduce((s,p)=>s+(+p.payValue||state.payValue),0))}*`;
}
function shareText(text){ if(navigator.share){navigator.share({text}).catch(()=>{});} else if(navigator.clipboard){navigator.clipboard.writeText(text).then(()=>alert('Texto copiado. Cole no WhatsApp.'));} else {prompt('Copie o texto:',text);} }
// ---------- global handlers ----------
window.__goal=(id,own)=>addGoal(id,own);
window.__keepDraw=idx=>{ if(!state.current) return; endMatch(idx); };
window.__cancelDraw=()=>{ state.pendingEnd=false; save(); render(); };
window.__contra=side=>{ const sel=$('contraSel-'+side); if(!sel||!sel.value) return; addGoal(sel.value,true); };
window.__toggleConfirm=id=>{const p=state.players.find(x=>x.id===id);p.confirmed=!p.confirmed;save();render();};
window.__toggleAdm=id=>{const p=state.players.find(x=>x.id===id);p.isAdm=!p.isAdm;save();render();};
window.__editPlayer=id=>{const p=state.players.find(x=>x.id===id);const n=prompt('Nome:',p.name);if(n)p.name=n.trim();const s=prompt('Habilidade 1-5:',p.skill);if(s)p.skill=Math.min(5,Math.max(1,+s||p.skill));save();render();};
window.__delPlayer=id=>{if(confirm('Excluir este jogador?')){state.players=state.players.filter(x=>x.id!==id);save();render();}};
window.__setMethod=(id,m)=>{const p=state.players.find(x=>x.id===id); const wasPaid=p.paid; p.paid=true; p.method=m; p.payValue=state.payValue; if(!wasPaid){state.transactions.push({id:uid(),type:'entrada',desc:`Pagamento — ${p.name}`,value:+p.payValue||state.payValue,date:todayStr(),method:m});} else {const tx=state.transactions.find(t=>t.desc===`Pagamento — ${p.name}`); if(tx)tx.method=m;} save();render();};
window.__unpay=id=>{const p=state.players.find(x=>x.id===id);p.paid=false;p.method=null;state.transactions=state.transactions.filter(t=>t.desc!==`Pagamento — ${p.name}`);save();render();};
window.__delMatch=id=>{if(confirm('Excluir este resultado?')){state.matches=state.matches.filter(x=>x.id!==id);save();render();}};
window.__editTx=id=>{const t=state.transactions.find(x=>x.id===id);const d=prompt('Descrição:',t.desc);if(d)t.desc=d;const v=prompt('Valor:',t.value);if(v)t.value=+v;save();render();};
window.__delTx=id=>{if(confirm('Excluir este lançamento?')){state.transactions=state.transactions.filter(x=>x.id!==id);save();render();}};
// ---------- events ----------
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tabs button').forEach(x=>x.classList.remove('active'));b.classList.add('active');['sorteio','placar','pagamentos'].forEach(t=>$('tab-'+t).classList.toggle('hidden',t!==b.dataset.tab));});
document.querySelectorAll('.rangeBtn').forEach(b=>b.onclick=()=>{document.querySelectorAll('.rangeBtn').forEach(x=>x.classList.remove('active'));b.classList.add('active');renderTop();});
$('addPlayerBtn').onclick=()=>{const n=$('newName').value.trim();if(!n)return;state.players.push({id:uid(),name:n,skill:+$('newSkill').value,confirmed:true,isAdm:false,paid:false,method:null,payValue:state.payValue});$('newName').value='';save();render();};
$('bulkBtn').onclick=()=>{const lines=$('bulkNames').value.split('\n').map(s=>s.trim()).filter(Boolean);lines.forEach(n=>state.players.push({id:uid(),name:n,skill:5,confirmed:true,isAdm:false,paid:false,method:null,payValue:state.payValue}));$('bulkNames').value='';save();render();};
$('confirmAllBtn').onclick=()=>{state.players.forEach(p=>p.confirmed=true);save();render();};
$('unconfirmAllBtn').onclick=()=>{ if(state.players.some(p=>p.paid)&&!confirm('Desmarcar todos e zerar pagamentos?'))return; state.players.forEach(p=>{p.confirmed=false; if(p.paid){p.paid=false;p.method=null;}}); state.transactions=state.transactions.filter(t=>!t.desc.startsWith('Pagamento — ')); save();render();};
$('drawBtn').onclick=doDraw;
$('drawAgainBtn').onclick=doDraw;
$('redrawBtn').onclick=doDraw;
let confirmClear=false;
function resetClearBtn(){ confirmClear=false; const b=$('clearTeamsBtn'); b.textContent='Limpar times'; b.className='btnGray'; $('cancelClearBtn').style.display='none'; }
$('clearTeamsBtn').onclick=()=>{
  if(!confirmClear){
    confirmClear=true;
    const b=$('clearTeamsBtn');
    b.textContent=(state.score.a+state.score.b>0||state.goals.length)?'Confirmar: limpar times e o placar atual':'Confirmar: limpar times';
    b.className='confirmRed';
    $('cancelClearBtn').style.display='inline-block';
    return;
  }
  state.queue=[]; state.current=null; state.score={a:0,b:0}; state.goals=[]; state.pendingEnd=false;
  resetClearBtn(); save(); render();
};
$('cancelClearBtn').onclick=()=>{ resetClearBtn(); };
$('endMatchBtn').onclick=()=>{if(!state.current)return; if(state.score.a===state.score.b){ state.pendingEnd=true; save(); render(); return; } if(!confirm('Encerrar este jogo? O perdedor completa a sobra / vai para o fim da fila.'))return; endMatch();};
$('undoGoalBtn').onclick=()=>{const g=state.goals.pop(); if(!g)return; if(g.own){ /* contra: desfaz no placar oposto */ } // simplificado: recalcula a partir dos gols restantes
  // Recalcula placar a partir de state.goals não é possível sem times; apenas volta 1 no placar maior
  if(state.score.a>=state.score.b&&state.score.a>0)state.score.a--; else if(state.score.b>0)state.score.b--; save();render();};
$('payValue').onchange=e=>{state.payValue=+e.target.value||20;save();render();};
$('markAllPaidBtn').onclick=()=>{state.players.filter(p=>p.confirmed&&!p.paid).forEach(p=>{p.paid=true;p.method=p.method||'Pix';p.payValue=state.payValue;state.transactions.push({id:uid(),type:'entrada',desc:`Pagamento — ${p.name}`,value:+p.payValue,date:todayStr(),method:p.method});});save();render();};
$('waPayBtn').onclick=()=>shareText(payReport());
$('copyPayBtn').onclick=()=>{navigator.clipboard?.writeText(payReport()).then(()=>alert('Relatório copiado.'));};
$('waTopBtn').onclick=()=>{const t=$('topList').innerText;shareText(`*RESENHA FC — Artilharia*\n${t}`);};
$('waCashBtn').onclick=()=>{const t=totals();shareText(`*RESENHA FC — Caixa ${todayStr()}*\nSaldo: ${BRL(t.bal)}\nEntradas: ${BRL(t.inn)}\nSaídas: ${BRL(t.out)}`);};
$('csvBtn').onclick=()=>{const rows=[['data','tipo','descricao','metodo','valor'],...state.transactions.map(t=>[t.date,t.type,t.desc,t.method||'',t.value])];const csv=rows.map(r=>r.map(x=>`"${String(x).replace(/"/g,'""')}"`).join(';')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='resenha-fc-caixa.csv';a.click();};
$('addTxBtn').onclick=()=>{const v=+$('txValue').value;if(!v||!$('txDesc').value.trim()){alert('Informe descrição e valor.');return;}state.transactions.push({id:uid(),type:$('txType').value,desc:$('txDesc').value.trim(),value:v,date:$('txDate').value||todayStr(),method:$('txMethod').value});$('txDesc').value='';$('txValue').value='';save();render();};
['filterPeriod','filterKind','filterSearch'].forEach(id=>$(id).oninput=renderTx);
$('txDate').value=todayStr();
initSupabase(); load().then(render);
