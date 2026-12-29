// Resenha FC — standalone (Supabase quando configurado, localStorage como fallback)
const BRL=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const todayStr=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const ymStr=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const uid=()=>Math.random().toString(36).slice(2)+Date.now().toString(36);
const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
let state={teamSize:5,players:[],queue:[],current:null,score:{a:0,b:0},goals:[],matches:[],transactions:[],payValue:20,pendingEnd:false,confirmEnd:false,extraGoals:[],reportTitle:'RESENHA FC — Pagamentos'};
let sb=null, shared=false, synced=false; // synced=true só depois de ler o Supabase: antes disso, salvar não pode sobrescrever os dados compartilhados com um estado local desatualizado
// estado só de tela (não salvo): rascunho do novo jogador e confirmações em dois passos
let pendingSkill=5, pendingAdm=false, confirmUnconfirm=false, confirmZeroTop=false, confirmZeroPay=false;
let confirmDelMatch=new Set(), confirmDelTx=new Set(), confirmDelPlayer=new Set();
let txTypeSel='saida', txCatSel='campo', periodSel='month', kindSel='all';
function cfg(){try{return window.RESENHA_CONFIG||{}}catch(e){return{}}}
function initSupabase(){const c=cfg(); if(c.SUPABASE_URL&&c.SUPABASE_ANON_KEY&&!String(c.SUPABASE_URL).includes('SEU_')&&window.supabase){try{sb=window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY);shared=true;}catch(e){sb=null;}} const n=document.getElementById('modeNotice'); if(shared){n.className='notice ok';n.textContent='Modo compartilhado ativo — todos os ADMs no mesmo link veem os mesmos dados.';} }
function saveLocal(){localStorage.setItem('resenha-fc-v1',JSON.stringify(state)); localStorage.setItem('resenha-fc-v1-ts',String(Date.now()));}
async function save(){ saveLocal(); if(!shared||!sb||!synced) return; try{ await sb.from('app_state').upsert({id:1,data:state,updated_at:new Date().toISOString()}); }catch(e){console.warn('Supabase save',e);} }
async function load(){ const raw=localStorage.getItem('resenha-fc-v1'); const localTs=+(localStorage.getItem('resenha-fc-v1-ts')||0); if(raw){try{state={...state,...JSON.parse(raw)};}catch(e){}} if(!Array.isArray(state.extraGoals))state.extraGoals=[]; if(!state.reportTitle)state.reportTitle='RESENHA FC — Pagamentos'; normalizeQueue(); if(shared&&sb){ try{ const {data}=await sb.from('app_state').select('data,updated_at').eq('id',1).single(); const remoteTs=data&&data.updated_at?Date.parse(data.updated_at):0; if(data&&data.data&&remoteTs>=localTs){ state={...state,...data.data}; if(!Array.isArray(state.extraGoals))state.extraGoals=[]; if(!state.reportTitle)state.reportTitle='RESENHA FC — Pagamentos'; normalizeQueue(); } else if(data&&data.data&&localTs>remoteTs){ synced=true; save(); } synced=true; sb.channel('resenha').on('postgres_changes',{event:'*',schema:'public',table:'app_state'},p=>{ if(p.new&&p.new.data){ const rt=p.new.updated_at?Date.parse(p.new.updated_at):0; const lt=+(localStorage.getItem('resenha-fc-v1-ts')||0); if(lt>rt) return; state={...state,...p.new.data}; if(!Array.isArray(state.extraGoals))state.extraGoals=[]; normalizeQueue(); saveLocal(); render();}}).subscribe(); }catch(e){console.warn('Supabase load',e);} } }
window.__reload=async()=>{ const b=$('reloadBtn'); if(b)b.textContent='Carregando...'; await load(); render(); if(b)b.textContent='Recarregar dados'; };
// ---------- números persistentes de time ----------
function normalizeQueue(){
  if(!Array.isArray(state.queue)) state.queue=[];
  state.queue=state.queue.map((t,i)=>{
    if(Array.isArray(t)) return {num:i+1,players:t.filter(Boolean)};
    if(t&&Array.isArray(t.players)) return {num:t.num||i+1,players:t.players.filter(Boolean)};
    return {num:i+1,players:[]};
  });
  // guarda: o jogo em campo nunca pode apontar para times que não existem mais (estado parcial/desatualizado travava a tela e o sorteio)
  if(state.current){ const [ai,bi]=state.current; if(!state.queue[ai]||!state.queue[bi]){ state.current=state.queue.length>=2?[0,1]:null; state.score={a:0,b:0}; state.goals=[]; } }
}
function nextTeamNum(){ return state.queue.reduce((m,t)=>Math.max(m,t.num||0),0)+1; }
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function teamSizes(n,N){ if(n<=0)return[]; if(n<=N)return[n]; if(n<2*N){const a=Math.ceil(n/2),b=n-a;return[a,b];} const full=Math.floor(n/N),r=n%N; const s=Array(full).fill(N); if(r)s.push(r); return s; }
function doDraw(){
  const conf=state.players.filter(p=>p.confirmed); const N=state.teamSize;
  if(conf.length<2){alert('Confirme pelo menos 2 jogadores.');return;}
  const sizes=teamSizes(conf.length,N); const teams=sizes.map(()=>[]);
  const adms=shuffle(conf.filter(p=>p.isAdm)), rest=shuffle(conf.filter(p=>!p.isAdm));
  // Equilíbrio por nível: ordena do mais forte ao mais fraco (o embaralhamento acima mantém a ordem aleatória dentro do mesmo nível, então o sorteio muda a cada vez)
  rest.sort((a,b)=>(+b.skill||0)-(+a.skill||0));
  if(sizes.length>=3){ if(adms[0])teams[0].push(adms[0]); if(adms[1])teams[1].push(adms[1]); for(let k=2;k<adms.length;k++){ teams[Math.min(2+(k-2),sizes.length-1)].push(adms[k]); } }
  else { adms.forEach((a,i)=>teams[i%2].push(a)); }
  // A sobra (time incompleto, quando existe) fica de fora do sorteio e recebe uma mistura de níveis (um de cada: 5, 4, 3...):
  // assim os 3 estrelas não ficam todos esperando na sobra e o time completado não sai forte demais.
  const sobraIdx=(sizes.length>1&&sizes[0]===N&&sizes[sizes.length-1]<N)?sizes.length-1:-1;
  if(sobraIdx>=0){
    const byLevel={}; rest.forEach(p=>{const s=+p.skill||0;(byLevel[s]=byLevel[s]||[]).push(p);});
    const levels=Object.keys(byLevel).map(Number).sort((a,b)=>b-a);
    let need=sizes[sobraIdx];
    while(need>0){
      let took=false;
      for(const lv of levels){
        if(need<=0)break;
        const p=byLevel[lv].shift();
        if(p){ teams[sobraIdx].push(p); const ix=rest.indexOf(p); if(ix>=0)rest.splice(ix,1); need--; took=true; }
      }
      if(!took)break;
    }
  }
  let order=shuffle(teams.map((_,i)=>i).filter(i=>i!==sobraIdx)); let dir=1;
  const snakeOrder=()=>{const o=[];for(let r=0;r<Math.max(...sizes);r++){const seq=dir>0?order:[...order].reverse();seq.forEach(t=>o.push(t));dir*=-1;}return o;};
  const seq=snakeOrder(); let ri=0;
  for(const t of seq){ if(teams[t].length<sizes[t] && ri<rest.length){ teams[t].push(rest[ri++]); } }
  teams.forEach((t,i)=>{if(i!==sobraIdx)while(t.length<sizes[i]&&ri<rest.length)t.push(rest[ri++]);});
  // Reforço do equilíbrio: nenhum time completo fica com mais jogadores 3 estrelas do que 5 estrelas, quando os totais permitem (não mexe em ADM nem na sobra).
  // Troca um 3 do time desbalanceado por um 4 de um time com folga: o time fraco ganha 1 ponto e o outro continua equilibrado.
  for(let tries=0;tries<20;tries++){
    const bad=teams.findIndex((t,i)=>i!==sobraIdx&&t.filter(p=>+p.skill===3).length>t.filter(p=>+p.skill===5).length);
    if(bad<0)break;
    let good=-1, p4=null;
    for(let i=0;i<teams.length;i++){ if(i===bad||i===sobraIdx)continue; const t=teams[i]; if(t.filter(p=>+p.skill===5).length-t.filter(p=>+p.skill===3).length<1)continue; const c=t.find(p=>+p.skill===4&&!p.isAdm); if(c){good=i;p4=c;break;} }
    if(good<0)break;
    const p3=teams[bad].find(p=>+p.skill===3&&!p.isAdm);
    if(!p3||!p4)break;
    teams[bad][teams[bad].indexOf(p3)]=p4;
    teams[good][teams[good].indexOf(p4)]=p3;
  }
  state.queue=teams.map((players,i)=>({num:i+1,players})); state.current=teams.length>=2?[0,1]:null; state.score={a:0,b:0}; state.goals=[]; state.confirmEnd=false; state.pendingEnd=false;
  save(); render();
}
function fillSobra(loser){
  let rest=[...loser]; const q=state.queue;
  while(rest.length){
    const last=q[q.length-1];
    if(last && last.players.length<state.teamSize){ const need=state.teamSize-last.players.length; const take=rest.splice(0,need); last.players.push(...take); }
    else { q.push({num:nextTeamNum(),players:rest.splice(0,state.teamSize)}); }
  }
}
function endMatch(keepIdx){
  if(!state.current) return;
  state.pendingEnd=false; state.confirmEnd=false;
  const [ai,bi]=state.current; const a=state.queue[ai], b=state.queue[bi];
  if(state.score.a===state.score.b){ const keep=keepIdx!=null?keepIdx:(confirm('Empate. Clique OK para manter o Time '+(a.num)+' em campo, ou Cancelar para manter o Time '+(b.num)+'.')?ai:bi); const winner=keep===ai?a:b, loser=keep===ai?b:a; recordMatch(a,b,winner.num); state.queue.splice(Math.max(ai,bi),1); state.queue.splice(Math.min(ai,bi),1); state.queue.unshift(winner); fillSobra(loser.players); }
  else { const win=state.score.a>state.score.b?ai:bi, lose=win===ai?bi:ai; const winner=state.queue[win], loser=state.queue[lose]; recordMatch(a,b,winner.num); state.queue.splice(Math.max(ai,bi),1); state.queue.splice(Math.min(ai,bi),1); state.queue.unshift(winner); fillSobra(loser.players); }
  state.current=state.queue.length>=2 && state.queue[0].players.length===state.teamSize && state.queue[1].players.length===state.teamSize ? [0,1] : (state.queue.length>=2?[0,1]:null);
  state.score={a:0,b:0}; state.goals=[]; save(); render();
}
function recordMatch(a,b,winNum){ const m={id:uid(),date:todayStr(),time:new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}),na:a.num,nb:b.num,winnerNum:winNum,a:a.players.map(p=>p.name),b:b.players.map(p=>p.name),sa:state.score.a,sb:state.score.b,goals:[...state.goals]}; state.matches.unshift(m); }
function recomputeScore(){
  if(!state.current){ state.score={a:0,b:0}; return; }
  const [ai,bi]=state.current; const A=state.queue[ai], B=state.queue[bi];
  if(!A||!A.players||!B||!B.players){ state.score={a:0,b:0}; return; }
  let a=0,b=0;
  state.goals.forEach(g=>{
    if(g.anon){ if(g.side==='a')a++; else b++; return; }
    const p=state.players.find(x=>x.name===g.name.replace(' (contra)',''));
    if(!p) return;
    const inA=A.players.some(x=>x.id===p.id);
    if(g.own){ if(inA)b++; else a++; }
    else { if(inA)a++; else b++; }
  });
  state.score={a,b};
}
function addGoal(playerId,own){
  if(!state.current)return; const [ai,bi]=state.current; const p=state.players.find(x=>x.id===playerId); if(!p)return;
  const inA=state.queue[ai].players.some(x=>x.id===playerId);
  if(own){ if(inA)state.score.b++; else state.score.a++; state.goals.push({name:p.name+' (contra)',date:todayStr(),own:true}); }
  else { if(inA)state.score.a++; else state.score.b++; state.goals.push({name:p.name,date:todayStr(),own:false}); }
  save(); render();
}
function addAnonGoal(side){ // gol sem artilheiro / gol contra do time: soma para o time "side" sem artilheiro
  if(!state.current)return;
  state.goals.push({name:'Gol sem artilheiro',date:todayStr(),own:true,anon:true,side});
  if(side==='a')state.score.a++; else state.score.b++;
  save(); render();
}
function playerGoalCount(playerId){
  const p=state.players.find(x=>x.id===playerId); if(!p) return 0;
  return state.goals.filter(g=>!g.own&&g.name===p.name).length;
}
// ---------- helpers de apresentação ----------
function teamNames(team){return (team||[]).map(p=>p.name);}
function sameRoster(a,b){return [...a].sort().join('|')=== [...b].sort().join('|');}
function teamWins(team){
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
function starsHtml(skill){ return `<span class="stars">${[1,2,3,4,5].map(i=>`<span class="${i<=skill?'':'off'}">★</span>`).join('')}</span>`; }
function scorersLine(m){
  const c={}; (m.goals||[]).filter(g=>!g.own).forEach(g=>{c[g.name]=(c[g.name]||0)+1;});
  return Object.entries(c).map(([n,x])=>`⚽ ${n} (${x})`).join(', ');
}
// ---------- render ----------
const $=id=>document.getElementById(id);
function render(){
  normalizeQueue();
  $('sizeLabel').textContent=`${state.teamSize} contra ${state.teamSize}`;
  $('sizeRow').innerHTML=[4,5,6,7,8,9,10].map(n=>`<button class="sizebtn ${state.teamSize===n?'active':''}" data-n="${n}">${n}</button>`).join('');
  document.querySelectorAll('.sizebtn').forEach(b=>b.onclick=()=>{state.teamSize=+b.dataset.n;save();render();});
  const conf=state.players.filter(p=>p.confirmed).length;
  const sizes=teamSizes(conf,state.teamSize);
  $('preview').textContent=conf?`Prévia: ${sizes.join(' + ')}  (${conf} confirmados)`:'Confirme jogadores para ver a prévia.';
  $('admCount').textContent=`ADMs marcados: ${state.players.filter(p=>p.isAdm).length}`;
  $('plantelCount').textContent=conf?`${conf} de ${state.players.length} confirmados • ${sizes.length} time${sizes.length===1?'':'s'} (${sizes.join(' + ')})`:`${state.players.length} no plantel`;
  // novo jogador: estrelas clicáveis + É ADM?
  $('newSkillStars').innerHTML=[1,2,3,4,5].map(i=>`<button type="button" class="${i<=pendingSkill?'':'off'}" onclick="window.__setNewSkill(${i})">★</button>`).join('');
  $('newSkillLabel').textContent=`${pendingSkill} de 5`;
  const na=$('newAdmBtn'); na.textContent=pendingAdm?'ADM ✓':'É ADM?'; na.classList.toggle('on',pendingAdm);
  // match
  const ma=$('matchArea');
  if(state.current){ const [ai,bi]=state.current; const A=state.queue[ai]||{num:0,players:[]},B=state.queue[bi]||{num:0,players:[]};
    const tied=state.score.a===state.score.b;
    const leader=state.score.a>state.score.b?A:(state.score.b>state.score.a?B:null);
    const anonA=state.goals.filter(g=>g.anon&&g.side==='a').length, anonB=state.goals.filter(g=>g.anon&&g.side==='b').length;
    const goalGroup=(label,team,goals,side)=>{
      const col=teamColor(team);
      return `<div class="goalTeamHead"><b style="color:${col}">${label}</b><span>${goals} gol${goals===1?'':'s'}</span></div>`
        + (team.players.map(p=>{const n=playerGoalCount(p.id);return `<div class="goalRow"><span class="goalName">${p.name}${p.isAdm?' <span class="badge">ADM</span>':''}${n?` <span class="scored">⚽×${n}</span>`:''}</span><span class="goalBtns">${n?`<button class="minusBtn" onclick="window.__undoPlayerGoal('${p.id}')">−</button>`:''}<button class="goalBtn" style="background:${col}" onclick="window.__goal('${p.id}',false)">+ Gol</button><button class="contraBtn" onclick="window.__goal('${p.id}',true)">Contra</button></span></div>`;}).join('')||'<p class="muted">Sem jogadores.</p>')
        + `<div class="anonRow"><span>Gol contra / sem artilheiro</span><button class="anonBtn" onclick="window.__anonGoal('${side}')">+ Gol</button></div>`;
    };
    ma.innerHTML=`
    <div class="matchTop">
      <div class="jogoLabel">JOGO ${gameNumber()} • EM CAMPO</div>
      <div class="scoreBig">
        <div class="sb-team"><b style="color:${teamColor(A)}">Time ${A.num}</b><span class="wins">${teamWins(A)} vitória${teamWins(A)===1?'':'s'}</span></div>
        <div class="sb-mid"><span class="sb-num">${state.score.a}</span><span class="sb-x">×</span><span class="sb-num">${state.score.b}</span></div>
        <div class="sb-team"><b style="color:${teamColor(B)}">Time ${B.num}</b><span class="wins">${teamWins(B)} vitória${teamWins(B)===1?'':'s'}</span></div>
      </div>
      ${(anonA||anonB)?`<p class="anonLine">${anonA?`⚽ Time ${A.num}: gol sem artilheiro${anonA>1?` ×${anonA}`:''} `:''}${anonB?`⚽ Time ${B.num}: gol sem artilheiro${anonB>1?` ×${anonB}`:''}`:''}</p>`:''}
      ${nextLineHtml()}
      ${state.pendingEnd&&tied?`<div class="drawBox"><p>Empate — quem fica em campo?</p><div class="keepBtns"><button class="keep1" style="background:${teamColor(A)};color:#04231a" onclick="window.__keepDraw(${ai})">Time ${A.num} fica</button><button class="keep2" style="background:${teamColor(B)};color:#04231a" onclick="window.__keepDraw(${bi})">Time ${B.num} fica</button></div><button class="cancelDraw" onclick="window.__cancelDraw()">Continuar jogando</button></div>`:''}
      ${state.confirmEnd&&!tied?`<div class="confirmBox"><div class="row"><button onclick="window.__confirmEnd()" style="background:var(--gold);color:#231a00">Confirmar: encerrar</button><button class="ghost" onclick="window.__cancelEnd()">Voltar ao jogo</button></div></div>`:''}
      <button class="endMatchBtn" style="background:${leader?teamColor(leader):'var(--gold)'}" onclick="window.__endMatch()">Encerrar jogo${leader?` — Time ${leader.num} venceu ${state.score.a} × ${state.score.b}`:tied?' — empate':''}</button>
      <p class="muted" style="margin:10px 0 0">${(()=>{const sobra=state.queue.find(t=>t.players.length<state.teamSize);return sobra?`Ao encerrar, o perdedor completa a sobra (${sobra.players.length}/${state.teamSize}) e o resto forma o próximo time.`:'Ao encerrar, o perdedor vai para o fim da fila.';})()}</p>
    </div>
    <div class="card goalsCard"><div class="goalsHead"><h2 class="goalsTitle">QUEM FEZ GOL?</h2>${state.goals.length?`<button class="undoPill" onclick="window.__undoGoal()">Desfazer último gol</button>`:''}</div>
      <div class="goalGrid">
        <div>${goalGroup('Time '+A.num,A,state.score.a,'a')}</div>
        <div>${goalGroup('Time '+B.num,B,state.score.b,'b')}</div>
      </div>
    </div>`;
  } else { ma.innerHTML='<div class="card"><p class="muted">Sorteie os times para começar.</p></div>'; }
  // barra inferior
  const paidConf=state.players.filter(p=>p.confirmed&&p.paid).length;
  $('drawBarCount').textContent=`${conf} confirmado${conf===1?'':'s'}`;
  $('drawBarSizes').textContent=conf?`${sizes.join(' + ')} • ${paidConf}/${conf} pagaram`:'Confirme jogadores para sortear.';
  $('drawAgainBtn').textContent=state.queue.length?'Sortear de novo':'Sortear times';
  const unpaid=conf-paidConf;
  const pb=$('payBadge'); pb.textContent=unpaid; pb.style.display=unpaid?'flex':'none';
  // times
  $('queueArea').innerHTML=state.queue.length? state.queue.map((t,i)=>{
    const isCur=state.current&&state.current.includes(i);
    const isNext=!isCur&&i===2;
    const isSobra=t.players.length<state.teamSize;
    const status=isCur?'Em campo':isSobra?'Sobra':isNext?'Próximo':'Esperando';
    const cls=isCur?'campo':isNext?'proximo':'esp';
    const n=t.players.length, wins=teamWins(t);
    return `<div class="teamCardOrig" style="--tc:${teamColor(t)}"><div class="tcHead"><b>Time ${t.num}</b><span class="tcBadge ${cls}">${status}</span></div><p class="tcSum">${n} jogador${n===1?'':'es'} • soma ${teamSum(t)} • média ${teamAvg(t).toFixed(1)} • ${wins} vitória${wins===1?'':'s'}</p>${t.players.map(p=>`<div class="tcPlayer"><span>${p.name}${p.isAdm?' <span class="badge">ADM</span>':''}</span>${starsHtml(p.skill)}</div>`).join('')||'—'}</div>`;
  }).join(''):'<p class="muted">Nenhum time na fila.</p>';
  // resultados de hoje
  const today=state.matches.filter(m=>m.date===todayStr());
  $('todayResults').innerHTML=today.length?today.map((m,idx)=>{const num=state.matches.length-idx;return `<div class="player" style="background:transparent;border:0;padding:10px 0"><div>Jogo ${num} — Time ${m.na??'?'} <b>${m.sa} × ${m.sb}</b> Time ${m.nb??'?'}</div><div style="text-align:right"><span class="muted" style="font-size:12px">${scorersLine(m)||'Sem gols'}</span><br><span class="muted" style="font-size:12px">${m.time||''}</span></div></div>`;}).join(''):'<p class="muted">Nenhum jogo encerrado hoje ainda.</p>';
  // aviso de descarte do placar
  const dw=$('discardWarn');
  if(state.current&&(state.score.a+state.score.b>0)){ dw.style.display='block'; dw.textContent=`Sortear de novo ou limpar os times descarta o placar atual (${state.score.a} × ${state.score.b}).`; }
  else { dw.style.display='none'; dw.textContent=''; }
  // plantel (ordem alfabética)
  const sorted=[...state.players].sort((a,b)=>norm(a.name).localeCompare(norm(b.name)));
  $('plantelList').innerHTML=sorted.map(p=>`<div class="playerCard">
    <div class="playerTop"><button class="pillConf ${p.confirmed?'on':'off'}" onclick="window.__toggleConfirm('${p.id}')">${p.confirmed?'Confirmado':'Ausente'}</button><b>${p.name}</b>${p.isAdm?' <span class="badge">ADM</span>':''}</div>
    <div class="playerStars"><span class="starPick">${[1,2,3,4,5].map(i=>`<button type="button" class="${i<=p.skill?'':'off'}" onclick="window.__setSkill('${p.id}',${i})">★</button>`).join('')}</span><span>${p.skill} de 5</span>
      <button class="payPill ${p.paid?'paid':'unpaid'}" onclick="window.__togglePay('${p.id}')">${p.paid?`Pagou ✓ ${p.method||''}`.trim():'Não pagou'}</button></div>
    <div class="playerActions"><button class="small ${p.isAdm?'':'ghost'}" onclick="window.__toggleAdm('${p.id}')">${p.isAdm?'ADM ✓':'ADM'}</button><button class="small ghost" onclick="window.__editPlayer('${p.id}')">Editar</button>${confirmDelPlayer.has(p.id)?`<button class="small delConfirm" onclick="window.__delPlayer('${p.id}')">Excluir mesmo?</button><button class="small ghost" onclick="window.__cancelDelPlayer('${p.id}')">Cancelar</button>`:`<button class="small danger" onclick="window.__delPlayer('${p.id}')">Excluir</button>`}</div>
  </div>`).join('')||'<p class="muted">Plantel vazio — adicione jogadores.</p>';
  renderTop(); renderPay(); renderTx();
}
function topCounts(range){
  const now=new Date(), ym=ymStr(now), td=todayStr();
  const counts={};
  const add=(name,date)=>{ if(range==='today'&&date!==td)return; if(range==='month'&&!date.startsWith(ym))return; counts[name]=(counts[name]||0)+1; };
  state.matches.forEach(m=>m.goals.filter(g=>!g.own).forEach(g=>add(g.name,m.date)));
  (state.extraGoals||[]).forEach(g=>add(g.name,g.date));
  return Object.entries(counts).sort((a,b)=>b[1]-a[1]);
}
function renderTop(){
  const range=document.querySelector('.rangeBtn.active')?.dataset.range||'today';
  const list=topCounts(range);
  const max=list.length?list[0][1]:1;
  $('topList').innerHTML=list.length?list.map(([n,c],i)=>`<div class="topRow"><span class="pos">${i<3?['🥇','🥈','🥉'][i]:i+1}</span><span class="nm">${n}<span class="bar"><i style="width:${Math.round(c/max*100)}%"></i></span></span><span class="cnt">${c} gol${c>1?'s':''}</span></div>`).join(''):'<p class="muted">Sem gols registrados neste período.</p>';
  const todayM=state.matches.filter(m=>m.date===todayStr());
  const goalsToday=todayM.reduce((s,m)=>s+m.goals.filter(g=>!g.own).length,0)+(state.extraGoals||[]).filter(g=>g.date===todayStr()).length;
  const all=topCounts('all'); const topScorer=all.length?`${all[0][0]} • ${all[0][1]} gol${all[0][1]>1?'s':''}`:'—';
  $('topStats').innerHTML=`<div class="statCard"><b>${todayM.length}</b><span>jogos hoje</span></div><div class="statCard"><b>${goalsToday}</b><span>gols • hoje</span></div><div class="statCard"><b style="font-size:16px">${topScorer}</b><span>artilheiro</span></div>`;
  $('topReport').textContent=list.length?`*RESENHA FC — Artilharia (${range==='today'?'Hoje':range==='month'?'Este mês':'Geral'})*\n\n${list.map(([n,c],i)=>`${i+1}. ${n} — ${c} gol${c>1?'s':''}`).join('\n')}`:'Sem gols neste período.';
  // select de jogadores para "Adicionar gol"
  $('addGoalPlayer').innerHTML=[...state.players].sort((a,b)=>norm(a.name).localeCompare(norm(b.name))).map(p=>`<option value="${p.id}">${p.name}</option>`).join('')||'<option value="">Sem jogadores</option>';
  $('resultsList').innerHTML=state.matches.slice(0,20).map(m=>{const num=state.matches.length-state.matches.indexOf(m);const del=confirmDelMatch.has(m.id);return `<div class="player"><div>Time ${m.na??'?'} × Time ${m.nb??'?'} — <b>${m.sa} × ${m.sb}</b><br><span class="muted">${m.date}${m.time?` • ${m.time}`:''} • ${scorersLine(m)||'Sem gols'}</span></div><div class="row">${del?`<button class="small delConfirm" onclick="window.__delMatch('${m.id}')">Confirmar: excluir resultado e gols</button><button class="small ghost" onclick="window.__cancelDelMatch('${m.id}')">Cancelar</button>`:`<button class="small danger" onclick="window.__delMatch('${m.id}')">Excluir resultado</button>`}</div></div>`;}).join('')||'<p class="muted">Nenhum resultado ainda.</p>';
}
function totals(){let inn=0,out=0;state.transactions.forEach(t=>{if(t.type==='entrada')inn+=+t.value||0;else out+=+t.value||0;});return{inn,out,bal:inn-out};}
function monthTotals(ym){let inn=0,out=0;state.transactions.forEach(t=>{if(!t.date.startsWith(ym))return;if(t.type==='entrada')inn+=+t.value||0;else out+=+t.value||0;});return{inn,out,bal:inn-out};}
function renderPay(){
  const t=totals(); $('balance').textContent=BRL(t.bal); $('inTotal').textContent=BRL(t.inn); $('outTotal').textContent=BRL(t.out);
  const ym=ymStr(); const mt=monthTotals(ym); $('monthTotal').textContent=BRL(mt.bal);
  const conf=state.players.filter(p=>p.confirmed), paid=state.players.filter(p=>p.paid), unpaidConf=state.players.filter(p=>!p.paid);
  const arrec=paid.reduce((s,p)=>s+(+p.payValue||state.payValue),0);
  const falta=unpaidConf.reduce((s,p)=>s+(+p.payValue||state.payValue),0);
  $('cashNote').textContent=unpaidConf.length?`A receber: ${BRL(falta)} (${unpaidConf.length} jogador${unpaidConf.length===1?'':'es'} ainda não pagaram)`:'Todos pagaram.';
  $('paySubtitle').textContent=`${BRL(state.payValue)} por jogador confirmado`;
  const ub=$('unpaidBadge'); ub.textContent=unpaidConf.length; ub.style.display=unpaidConf.length?'inline-block':'none';
  $('statArrec').textContent=BRL(arrec); $('statFalta').textContent=BRL(falta); $('statPagaram').textContent=`${paid.length}/${state.players.length}`;
  $('payProgress').style.width=state.players.length?Math.round(paid.length/state.players.length*100)+'%':'0%';
  const byMethod={Pix:0,Dinheiro:0,'Cartão':0}; paid.forEach(p=>{const m=p.method||'Pix'; byMethod[m]=(byMethod[m]||0)+(+p.payValue||state.payValue);});
  $('methodCards').innerHTML=Object.entries(byMethod).map(([k,v])=>`<div class="methodCard"><span>${k}</span><b>${BRL(v)}</b></div>`).join('');
  const sorted=[...state.players].sort((a,b)=>norm(a.name).localeCompare(norm(b.name)));
  $('paidTitle').textContent=`Pagaram (${paid.length})`;
  $('paidList').innerHTML=sorted.filter(p=>p.paid).map(p=>`<div class="payLine"><span>✅ ${p.name}</span><span class="row"><span class="chip on">${p.method||'Pix'}</span><button class="small ghost" onclick="window.__setMethod('${p.id}','Pix')">Pix</button><button class="small ghost" onclick="window.__setMethod('${p.id}','Dinheiro')">Dinheiro</button><button class="small ghost" onclick="window.__setMethod('${p.id}','Cartão')">Cartão</button><button class="small danger" onclick="window.__unpay('${p.id}')">Desmarcar</button></span></div>`).join('')||'<p class="muted">Ninguém pagou ainda.</p>';
  $('unpaidTitle').textContent=`Não pagaram (${unpaidConf.length})`;
  $('unpaidList').innerHTML=sorted.filter(p=>!p.paid).map(p=>`<div class="payLine"><span>❌ ${p.name}</span><span class="row"><button class="small" onclick="window.__setMethod('${p.id}','Pix')">Pix</button><button class="small" onclick="window.__setMethod('${p.id}','Dinheiro')">Dinheiro</button><button class="small" onclick="window.__setMethod('${p.id}','Cartão')">Cartão</button></span></div>`).join('')||'<p class="muted">Todos pagaram.</p>';
  $('payReportText').textContent=payReport();
}
function renderTx(){
  // chips de período e tipo
  $('periodChips').innerHTML=[['month','Este mês'],['last','Mês passado'],['30','Últimos 30 dias'],['all','Todo o histórico']].map(([v,l])=>`<button class="chip ${periodSel===v?'on':''}" onclick="window.__setPeriod('${v}')">${l}</button>`).join('');
  $('kindChips').innerHTML=[['all','Tudo'],['entrada','Entradas'],['saida','Saídas']].map(([v,l])=>`<button class="chip ${kindSel===v?'on':''}" onclick="window.__setKind('${v}')">${l}</button>`).join('');
  // onde está o dinheiro (líquido por forma)
  const net={Pix:0,Dinheiro:0,'Cartão':0,'Não informar':0};
  state.transactions.forEach(x=>{const m=x.method||'Não informar'; if(!(m in net))net[m]=0; net[m]+= (x.type==='entrada'?1:-1)*(+x.value||0);});
  $('whereMoney').innerHTML=Object.entries(net).filter(([,v])=>v!==0).map(([k,v])=>`<div class="methodCard"><span>${k}</span><b>${BRL(v)}</b></div>`).join('')||'<p class="muted">Sem lançamentos.</p>';
  const per=periodSel, kind=kindSel, q=norm($('filterSearch').value||'');
  const now=new Date(), ym=ymStr(now), last=ymStr(new Date(now.getFullYear(),now.getMonth()-1,1));
  let list=[...state.transactions].sort((a,b)=>b.date.localeCompare(a.date));
  list=list.filter(t=>{ if(kind!=='all'&&t.type!==kind)return false; if(per==='month'&&!t.date.startsWith(ym))return false; if(per==='last'&&!t.date.startsWith(last))return false; if(per==='30'&&new Date(t.date)<new Date(Date.now()-30*864e5))return false; if(q&&!norm(t.desc).includes(q)&&!norm(t.method||'').includes(q)&&!norm(t.cat||'').includes(q))return false; return true;});
  const inn=list.filter(x=>x.type==='entrada').reduce((s,x)=>s+ +x.value,0), out=list.filter(x=>x.type==='saida').reduce((s,x)=>s+ +x.value,0);
  $('txTotals').textContent=`Entradas ${BRL(inn)} • Saídas ${BRL(out)} • Resultado ${BRL(inn-out)} (${list.length} lançamento${list.length===1?'':'s'})`;
  // caixa ao fim de cada dia (acumulado)
  const asc=[...state.transactions].sort((a,b)=>a.date.localeCompare(b.date));
  const endBal={}; let run=0; asc.forEach(x=>{run+=(x.type==='entrada'?1:-1)*(+x.value||0); endBal[x.date]=run;});
  let html='', cur='';
  list.forEach(t=>{ if(t.date!==cur){cur=t.date; const day=list.filter(x=>x.date===cur); const di=day.filter(x=>x.type==='entrada').reduce((s,x)=>s+ +x.value,0), do_=day.filter(x=>x.type==='saida').reduce((s,x)=>s+ +x.value,0); html+=`<h3 class="txDay">${cur} — Entradas ${BRL(di)} • Saídas ${BRL(do_)} • Dia ${BRL(di-do_)} • Caixa ao fim do dia: ${BRL(endBal[cur]||0)}</h3>`; }
    const del=confirmDelTx.has(t.id);
    html+=`<div class="txRow"><div>${t.type==='entrada'?'🟢':'🔴'} <b>${t.desc}</b><br><span class="muted">${t.cat||''}${t.cat?' • ':''}${t.method||''} • ${t.date}</span></div><div class="row"><b>${t.type==='entrada'?'+':'−'} ${BRL(+t.value)}</b><button class="small ghost" onclick="window.__editTx('${t.id}')">Editar</button>${del?`<button class="small delConfirm" onclick="window.__delTx('${t.id}')">Excluir mesmo?</button><button class="small ghost" onclick="window.__cancelDelTx('${t.id}')">Cancelar</button>`:`<button class="small danger" onclick="window.__delTx('${t.id}')">Excluir</button>`}</div></div>`;});
  $('txList').innerHTML=html||'<p class="muted">Sem lançamentos neste filtro.</p>';
  // despesas por categoria
  const cats={}; state.transactions.filter(x=>x.type==='saida').forEach(x=>{const c=x.cat||'outra despesa'; cats[c]=(cats[c]||0)+ +x.value;});
  const catMax=Math.max(1,...Object.values(cats));
  $('catExpenses').innerHTML=Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([c,v])=>`<div class="catBarRow"><div class="lbl"><span>${c}</span><b>${BRL(v)}</b></div><div class="bar"><i style="width:${Math.round(v/catMax*100)}%"></i></div></div>`).join('')||'<p class="muted">Sem despesas registradas.</p>';
  // resumo por mês
  const byMonth={}; state.transactions.forEach(x=>{const m=x.date.slice(0,7); byMonth[m]=byMonth[m]||{inn:0,out:0}; if(x.type==='entrada')byMonth[m].inn+=+x.value; else byMonth[m].out+=+x.value;});
  $('monthSummary').innerHTML=Object.entries(byMonth).sort((a,b)=>b[0].localeCompare(a[0])).map(([m,v])=>`<div class="payLine"><span>${m}</span><span>Entradas ${BRL(v.inn)} • Saídas ${BRL(v.out)} • <b>${BRL(v.inn-v.out)}</b></span></div>`).join('')||'<p class="muted">Sem lançamentos.</p>';
  // chips de categoria do formulário
  const catsFor=txTypeSel==='saida'?['campo','árbitro','suprimentos','outra despesa']:['pagamento de atleta','saldo inicial','outro recebimento'];
  $('txCatChips').innerHTML=catsFor.map(c=>`<button class="chip ${txCatSel===c?'on':''}" onclick="window.__setTxCat('${c}')">${c}</button>`).join('');
  $('txTypeSaida').classList.toggle('off',txTypeSel!=='saida');
  $('txTypeEntrada').classList.toggle('off',txTypeSel!=='entrada');
  const ab=$('addTxBtn'); ab.textContent=txTypeSel==='saida'?'Lançar despesa':'Lançar entrada'; ab.style.background=txTypeSel==='saida'?'var(--red)':'var(--gold)'; ab.style.color=txTypeSel==='saida'?'#fff':'#231a00';
}
function payReport(){
  const paid=state.players.filter(p=>p.paid), unpaid=state.players.filter(p=>!p.paid);
  const by={}; paid.forEach(p=>{by[p.method||'Sem forma']=(by[p.method||'Sem forma']||0)+(+p.payValue||state.payValue);});
  const total=paid.reduce((s,p)=>s+(+p.payValue||state.payValue),0);
  return `*${state.reportTitle||'RESENHA FC — Pagamentos'} ${todayStr()}*\n\n*Pagaram:*\n${paid.map(p=>`✅ ${p.name} — ${p.method||'Sem forma'} — ${BRL(+p.payValue||state.payValue)}`).join('\n')||'Ninguém ainda'}\n\n*Não pagaram:*\n${unpaid.map(p=>`❌ ${p.name}`).join('\n')||'Todos pagaram'}\n\n${Object.entries(by).map(([k,v])=>`${k==='Pix'?'💳':k==='Dinheiro'?'💵':k==='Cartão'?'💳':'•'} ${k}: *${BRL(v)}*`).join('\n')}\n*Total arrecadado: ${BRL(total)}*\n*Faltam: ${BRL(unpaid.reduce((s,p)=>s+(+p.payValue||state.payValue),0))}*`;
}
function cashSummary(){
  const t=totals(); const unpaidConf=state.players.filter(p=>!p.paid);
  const falta=unpaidConf.reduce((s,p)=>s+(+p.payValue||state.payValue),0);
  return `*RESENHA FC — Caixa ${todayStr()}*\nSaldo: ${BRL(t.bal)}\nEntradas: ${BRL(t.inn)}\nSaídas: ${BRL(t.out)}\nA receber: ${BRL(falta)}`;
}
function shareText(text){ if(navigator.share){navigator.share({text}).catch(()=>{});} else if(navigator.clipboard){navigator.clipboard.writeText(text).then(()=>alert('Texto copiado. Cole no WhatsApp.'));} else {prompt('Copie o texto:',text);} }
// ---------- global handlers ----------
window.__goal=(id,own)=>addGoal(id,own);
window.__anonGoal=side=>addAnonGoal(side);
window.__undoGoal=()=>{const g=state.goals.pop(); if(!g)return; recomputeScore(); save(); render();};
window.__undoPlayerGoal=id=>{const p=state.players.find(x=>x.id===id); if(!p)return; for(let i=state.goals.length-1;i>=0;i--){ if(!state.goals[i].own&&state.goals[i].name===p.name){ state.goals.splice(i,1); break; } } recomputeScore(); save(); render();};
window.__endMatch=()=>{ if(!state.current)return; if(state.score.a===state.score.b){ state.pendingEnd=true; save(); render(); return; } if(!state.confirmEnd){ state.confirmEnd=true; save(); render(); return; } endMatch(); };
window.__confirmEnd=()=>endMatch();
window.__cancelEnd=()=>{ state.confirmEnd=false; save(); render(); };
window.__keepDraw=idx=>{ if(!state.current) return; endMatch(idx); };
window.__cancelDraw=()=>{ state.pendingEnd=false; save(); render(); };
window.__toggleConfirm=id=>{const p=state.players.find(x=>x.id===id);p.confirmed=!p.confirmed;save();render();};
window.__toggleAdm=id=>{const p=state.players.find(x=>x.id===id);p.isAdm=!p.isAdm;save();render();};
window.__setSkill=(id,n)=>{const p=state.players.find(x=>x.id===id);p.skill=n;save();render();};
window.__setNewSkill=n=>{pendingSkill=n;render();};
window.__togglePay=id=>{const p=state.players.find(x=>x.id===id); if(p.paid) window.__unpay(id); else window.__setMethod(id,'Pix');};
window.__editPlayer=id=>{const p=state.players.find(x=>x.id===id);const n=prompt('Nome:',p.name);if(n)p.name=n.trim();const s=prompt('Habilidade 1-5:',p.skill);if(s)p.skill=Math.min(5,Math.max(1,+s||p.skill));save();render();};
window.__delPlayer=id=>{ if(!confirmDelPlayer.has(id)){ confirmDelPlayer.add(id); render(); return; } confirmDelPlayer.delete(id); state.players=state.players.filter(x=>x.id!==id);save();render();};
window.__cancelDelPlayer=id=>{confirmDelPlayer.delete(id);render();};
function payTxFor(name){ return state.transactions.find(t=>t.desc===`Pagamento — ${name}` && t.date===todayStr()); }
window.__setMethod=(id,m)=>{const p=state.players.find(x=>x.id===id); p.paid=true; p.method=m; p.payValue=state.payValue; const tx=payTxFor(p.name); if(tx){tx.method=m; tx.value=+p.payValue||state.payValue;} else {state.transactions.push({id:uid(),type:'entrada',desc:`Pagamento — ${p.name}`,cat:'pagamento de atleta',value:+p.payValue||state.payValue,date:todayStr(),method:m});} save();render();};
window.__unpay=id=>{const p=state.players.find(x=>x.id===id);p.paid=false;p.method=null;save();render();};
window.__delMatch=id=>{ if(!confirmDelMatch.has(id)){ confirmDelMatch.add(id); render(); return; } confirmDelMatch.delete(id); state.matches=state.matches.filter(x=>x.id!==id);save();render();};
window.__cancelDelMatch=id=>{confirmDelMatch.delete(id);render();};
window.__editTx=id=>{const t=state.transactions.find(x=>x.id===id);const d=prompt('Descrição:',t.desc);if(d)t.desc=d;const v=prompt('Valor:',t.value);if(v)t.value=+v;save();render();};
window.__delTx=id=>{ if(!confirmDelTx.has(id)){ confirmDelTx.add(id); render(); return; } confirmDelTx.delete(id); state.transactions=state.transactions.filter(x=>x.id!==id);save();render();};
window.__cancelDelTx=id=>{confirmDelTx.delete(id);render();};
window.__setPeriod=v=>{periodSel=v;renderTx();};
window.__setKind=v=>{kindSel=v;renderTx();};
window.__setTxCat=c=>{txCatSel=c;renderTx();};
// ---------- events ----------
function switchTab(tab){
  document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));
  ['sorteio','placar','pagamentos'].forEach(t=>$('tab-'+t).classList.toggle('hidden',t!==tab));
  $('mainEl').classList.toggle('pad-sm',tab!=='sorteio');
  $('drawBar').style.display=tab==='sorteio'?'':'none';
}
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
document.querySelectorAll('.rangeBtn').forEach(b=>b.onclick=()=>{document.querySelectorAll('.rangeBtn').forEach(x=>x.classList.remove('active'));b.classList.add('active');renderTop();});
$('newAdmBtn').onclick=()=>{pendingAdm=!pendingAdm;render();};
$('addPlayerBtn').onclick=()=>{const n=$('newName').value.trim();if(!n)return;state.players.push({id:uid(),name:n,skill:pendingSkill,confirmed:true,isAdm:pendingAdm,paid:false,method:null,payValue:state.payValue});$('newName').value='';pendingAdm=false;pendingSkill=5;save();render();};
$('bulkBtn').onclick=()=>{const lines=$('bulkNames').value.split('\n').map(s=>s.trim()).filter(Boolean);lines.forEach(n=>state.players.push({id:uid(),name:n,skill:5,confirmed:true,isAdm:false,paid:false,method:null,payValue:state.payValue}));$('bulkNames').value='';save();render();};
$('confirmAllBtn').onclick=()=>{state.players.forEach(p=>p.confirmed=true);save();render();};
$('unconfirmAllBtn').onclick=()=>{
  const b=$('unconfirmAllBtn');
  if(!confirmUnconfirm){ confirmUnconfirm=true; b.textContent='Confirmar: desmarcar todos'; b.className='confirmRed small'; $('cancelUnconfirmBtn').style.display='inline-block'; return; }
  confirmUnconfirm=false; b.textContent='Desmarcar todos'; b.className='ghost small'; $('cancelUnconfirmBtn').style.display='none';
  state.players.forEach(p=>{p.confirmed=false;}); save();render();
};
$('cancelUnconfirmBtn').onclick=()=>{confirmUnconfirm=false;const b=$('unconfirmAllBtn');b.textContent='Desmarcar todos';b.className='ghost small';$('cancelUnconfirmBtn').style.display='none';};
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
  state.queue=[]; state.current=null; state.score={a:0,b:0}; state.goals=[]; state.pendingEnd=false; state.confirmEnd=false;
  resetClearBtn(); save(); render();
};
$('cancelClearBtn').onclick=()=>{ resetClearBtn(); };
$('waTopBtn').onclick=()=>shareText($('topReport').textContent);
$('copyTopBtn').onclick=()=>{navigator.clipboard?.writeText($('topReport').textContent).then(()=>alert('Artilharia copiada.'));};
$('addGoalBtn').onclick=()=>{const id=$('addGoalPlayer').value; const p=state.players.find(x=>x.id===id); if(!p)return; state.extraGoals.push({name:p.name,date:todayStr()}); save(); render();};
$('zeroTopBtn').onclick=()=>{
  const b=$('zeroTopBtn');
  if(!confirmZeroTop){ confirmZeroTop=true; b.textContent='Confirmar: zerar artilharia e resultados'; b.className='confirmRed'; $('cancelZeroTopBtn').style.display='inline-block'; return; }
  confirmZeroTop=false; b.textContent='Zerar artilharia e resultados'; b.className='btnGray'; $('cancelZeroTopBtn').style.display='none';
  state.matches=[]; state.extraGoals=[]; save(); render();
};
$('cancelZeroTopBtn').onclick=()=>{confirmZeroTop=false;const b=$('zeroTopBtn');b.textContent='Zerar artilharia e resultados';b.className='btnGray';$('cancelZeroTopBtn').style.display='none';};
$('payValue').onchange=e=>{state.payValue=+e.target.value||20;save();render();};
$('savePaySettingsBtn').onclick=()=>{state.payValue=+$('payValue').value||20; state.reportTitle=$('reportTitle').value.trim()||'RESENHA FC — Pagamentos'; $('reportTitle').value=state.reportTitle; save(); render(); alert('Valor e título salvos.');};
$('markAllPaidBtn').onclick=()=>{const m=$('markAllMethod').value; state.players.filter(p=>p.confirmed&&!p.paid).forEach(p=>{p.paid=true;p.method=m;p.payValue=state.payValue;const tx=payTxFor(p.name); if(tx){tx.method=m; tx.value=+p.payValue;} else {state.transactions.push({id:uid(),type:'entrada',desc:`Pagamento — ${p.name}`,cat:'pagamento de atleta',value:+p.payValue,date:todayStr(),method:m});}});save();render();};
$('zeroPayBtn').onclick=()=>{
  const b=$('zeroPayBtn');
  if(!confirmZeroPay){ confirmZeroPay=true; b.textContent='Confirmar: zerar marcações'; b.className='confirmRed small'; $('cancelZeroPayBtn').style.display='inline-block'; return; }
  confirmZeroPay=false; b.textContent='Zerar marcações (nova pelada)'; b.className='btnGray small'; $('cancelZeroPayBtn').style.display='none';
  state.players.forEach(p=>{if(p.paid){p.paid=false;p.method=null;}}); save(); render();
};
$('cancelZeroPayBtn').onclick=()=>{confirmZeroPay=false;const b=$('zeroPayBtn');b.textContent='Zerar marcações (nova pelada)';b.className='btnGray small';$('cancelZeroPayBtn').style.display='none';};
$('waPayBtn').onclick=()=>shareText(payReport());
$('copyPayBtn').onclick=()=>{navigator.clipboard?.writeText(payReport()).then(()=>alert('Relatório copiado.'));};
$('waCashBtn').onclick=()=>shareText(cashSummary());
$('copyCashBtn').onclick=()=>{navigator.clipboard?.writeText(cashSummary()).then(()=>alert('Resumo copiado.'));};
$('csvBtn').onclick=()=>{const rows=[['data','tipo','descricao','categoria','metodo','valor'],...state.transactions.map(t=>[t.date,t.type,t.desc,t.cat||'',t.method||'',t.value])];const csv=rows.map(r=>r.map(x=>`"${String(x).replace(/"/g,'""')}"`).join(';')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='resenha-fc-caixa.csv';a.click();};
$('innerTabQuem').onclick=()=>{$('payQuem').classList.remove('hidden');$('payCaixa').classList.add('hidden');$('innerTabQuem').classList.add('active');$('innerTabCaixa').classList.remove('active');};
$('innerTabCaixa').onclick=()=>{$('payCaixa').classList.remove('hidden');$('payQuem').classList.add('hidden');$('innerTabCaixa').classList.add('active');$('innerTabQuem').classList.remove('active');};
$('txTypeSaida').onclick=()=>{txTypeSel='saida';txCatSel='campo';renderTx();};
$('txTypeEntrada').onclick=()=>{txTypeSel='entrada';txCatSel='pagamento de atleta';renderTx();};
$('addTxBtn').onclick=()=>{const v=+$('txValue').value;if(!v||!$('txDesc').value.trim()){alert('Informe descrição e valor.');return;}state.transactions.push({id:uid(),type:txTypeSel,desc:$('txDesc').value.trim(),cat:txCatSel,value:v,date:$('txDate').value||todayStr(),method:$('txMethod').value});$('txDesc').value='';$('txValue').value='';save();render();};
$('filterSearch').oninput=renderTx;
$('txDate').value=todayStr();
$('reportTitle').value=state.reportTitle;
initSupabase(); load().then(render);
