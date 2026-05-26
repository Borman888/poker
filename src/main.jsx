import React, {useMemo, useState} from 'react';
import { createRoot } from 'react-dom/client';
import { RotateCcw, Calculator, Users, Smartphone } from 'lucide-react';
import './style.css';

const SUITS = ['♠','♥','♦','♣'];
const RANKS = ['A','K','Q','J','T','9','8','7','6','5','4','3','2'];
const RANK_VALUE = { '2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,'T':10,'J':11,'Q':12,'K':13,'A':14 };
const POSITIONS = ['UTG','MP','CO','BTN','SB','BB'];
const deck = RANKS.flatMap(r => SUITS.map(s => ({ r, s, id: r+s, v: RANK_VALUE[r] })));
const zones = [
  {key:'hero', title:'Моя рука', limit:2},
  {key:'flop', title:'Флоп', limit:3},
  {key:'turn', title:'Терн', limit:1},
  {key:'river', title:'Ривер', limit:1},
  {key:'villains', title:'Карты оппонентов', limit:18},
];
function cardColor(s){return (s==='♥'||s==='♦')?'red':'black'}
function sortVals(vals){return [...vals].sort((a,b)=>b-a)}
function encode(cat, kickers){let n=cat*1e10; kickers.forEach((k,i)=>{n += k*Math.pow(100,4-i)}); return n;}
function evaluate(cards){
  const vals = cards.map(c=>c.v); const counts={}; vals.forEach(v=>counts[v]=(counts[v]||0)+1);
  const unique = sortVals([...new Set(vals)]);
  const suits={}; cards.forEach(c=>(suits[c.s]??=[]).push(c.v));
  let flushVals=null; for(const s of Object.keys(suits)){ if(suits[s].length>=5) flushVals=sortVals(suits[s]); }
  const straightHigh=(arr)=>{let u=sortVals([...new Set(arr)]); if(u.includes(14)) u.push(1); for(let i=0;i<=u.length-5;i++){ if(u[i]-u[i+4]===4) return u[i]; } return 0;};
  if(flushVals){ const sh=straightHigh(flushVals); if(sh) return {score:encode(8,[sh]), name:'стрит-флеш'}; }
  const groups=Object.entries(counts).map(([v,c])=>({v:+v,c})).sort((a,b)=> b.c-a.c || b.v-a.v);
  const four=groups.find(g=>g.c===4); if(four){ const k=unique.find(v=>v!==four.v); return {score:encode(7,[four.v,k]), name:'каре'}; }
  const trips=groups.filter(g=>g.c===3).map(g=>g.v); const pairs=groups.filter(g=>g.c===2).map(g=>g.v);
  if(trips.length && (pairs.length || trips.length>1)){ const t=trips[0]; const p=trips.length>1?trips[1]:pairs[0]; return {score:encode(6,[t,p]), name:'фулл-хаус'}; }
  if(flushVals) return {score:encode(5,flushVals.slice(0,5)), name:'флеш'};
  const sh=straightHigh(vals); if(sh) return {score:encode(4,[sh]), name:'стрит'};
  if(trips.length){ const ks=unique.filter(v=>v!==trips[0]).slice(0,2); return {score:encode(3,[trips[0],...ks]), name:'сет / тройка'}; }
  if(pairs.length>=2){ const ks=unique.filter(v=>v!==pairs[0]&&v!==pairs[1]).slice(0,1); return {score:encode(2,[pairs[0],pairs[1],...ks]), name:'две пары'}; }
  if(pairs.length===1){ const ks=unique.filter(v=>v!==pairs[0]).slice(0,3); return {score:encode(1,[pairs[0],...ks]), name:'пара'}; }
  return {score:encode(0,unique.slice(0,5)), name:'старшая карта'};
}
function bestKnownOpponentHands(villains){ const res=[]; for(let i=0;i<villains.length;i+=2){ if(villains[i]&&villains[i+1]) res.push([villains[i],villains[i+1]]); } return res; }
function randTake(arr,n){ const a=[...arr], out=[]; for(let i=0;i<n;i++){ const j=Math.floor(Math.random()*a.length); out.push(a.splice(j,1)[0]); } return out; }
function equity(state, trials=8000){
  const hero=state.hero; if(hero.length!==2) return null;
  const board=[...state.flop,...state.turn,...state.river];
  const known=[...hero,...board,...state.villains]; const used=new Set(known.map(c=>c.id));
  const dead=deck.filter(c=>!used.has(c.id)); const knownVillains=bestKnownOpponentHands(state.villains);
  const unknownCount=Math.max(0,state.players-1-knownVillains.length);
  let win=0,tie=0,lose=0;
  for(let t=0;t<trials;t++){
    let d=[...dead]; const needBoard=5-board.length; const runout=randTake(d,needBoard); d=d.filter(c=>!runout.includes(c));
    const finalBoard=[...board,...runout]; const villains=[...knownVillains];
    for(let i=0;i<unknownCount;i++){ const h=randTake(d,2); d=d.filter(c=>!h.includes(c)); villains.push(h); }
    const heroScore=evaluate([...hero,...finalBoard]).score; const scores=villains.map(h=>evaluate([...h,...finalBoard]).score);
    const max=Math.max(heroScore,...scores); const eqCount=[heroScore,...scores].filter(s=>s===max).length;
    if(heroScore===max && eqCount===1) win++; else if(heroScore===max) tie++; else lose++;
  }
  return {win:win/trials, tie:tie/trials, lose:lose/trials, hand:evaluate([...hero,...board]), trials};
}
function countOuts(state){
  const hero=state.hero; const board=[...state.flop,...state.turn,...state.river]; if(hero.length!==2 || board.length>=5 || board.length<3) return [];
  const used=new Set([...hero,...board,...state.villains].map(c=>c.id)); const current=evaluate([...hero,...board]).score;
  return deck.filter(c=>!used.has(c.id)).filter(c=>evaluate([...hero,...board,c]).score>current);
}
function advice(eq, pot, call){ if(!eq) return 'Введите 2 свои карты'; const e=eq.win+eq.tie*0.5; const potOdds = call>0 ? call/(pot+call) : 0; if(call>0 && e < potOdds*.85) return 'FOLD — эквити ниже пот-оддсов'; if(e>.68) return 'RAISE / BET — сильное преимущество'; if(e>.50) return 'BET или CALL — рука впереди'; if(e>.33) return 'CALL по шансам, без крупного рейза'; return call>0?'FOLD чаще всего':'CHECK, если можно бесплатно'; }
function pct(x){return (x*100).toFixed(1)+'%'}
function Card({c, small=false, selected=false, disabled=false, onClick}){ return <button className={`card ${cardColor(c.s)} ${small?'small':''} ${selected?'selected':''}`} disabled={disabled} onClick={()=>onClick?.(c)}><b>{c.r}</b><span>{c.s}</span></button> }
function App(){
  const [state,setState]=useState({players:6,pos:'UTG',pot:1000,call:0,active:'hero',hero:[],flop:[],turn:[],river:[],villains:[]});
  const selectedIds=new Set([...state.hero,...state.flop,...state.turn,...state.river,...state.villains].map(c=>c.id));
  const res=useMemo(()=>equity(state,6000),[state]); const outs=useMemo(()=>countOuts(state),[state]);
  function addCard(c){ const z=zones.find(z=>z.key===state.active); if(!z || selectedIds.has(c.id)) return; if(state[state.active].length>=z.limit) return; setState(s=>({...s,[s.active]:[...s[s.active],c]})); }
  function remove(zone,id){ setState(s=>({...s,[zone]:s[zone].filter(c=>c.id!==id)})); }
  function nextZone(){ const i=zones.findIndex(z=>z.key===state.active); setState(s=>({...s,active:zones[(i+1)%zones.length].key})); }
  function reset(){ setState({players:6,pos:'UTG',pot:1000,call:0,active:'hero',hero:[],flop:[],turn:[],river:[],villains:[]}); }
  const pot=Number(state.pot)||0, call=Number(state.call)||0;
  return <div className="app">
    <header><div><h1>♠ Poker Helper</h1><p>Texas Hold’em тренажёр equity, аутов и решения</p></div><Smartphone/></header>
    <section className="panel grid2">
      <label>Игроков за столом<select value={state.players} onChange={e=>setState({...state,players:+e.target.value})}>{[2,3,4,5,6,7,8,9,10].map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Позиция Hero<select value={state.pos} onChange={e=>setState({...state,pos:e.target.value})}>{POSITIONS.map(p=><option key={p}>{p}</option>)}</select></label>
      <label>Банк<input inputMode="numeric" value={state.pot} onChange={e=>setState({...state,pot:e.target.value})}/></label>
      <label>Нужно доколлить<input inputMode="numeric" value={state.call} onChange={e=>setState({...state,call:e.target.value})}/></label>
    </section>
    <section className="table panel">{zones.map(z=><div key={z.key} onClick={()=>setState({...state,active:z.key})} className={`zone ${state.active===z.key?'active':''}`}><div className="zoneHead"><span>{z.title}</span><em>{z.key==='villains'?'если известны':`${z.limit} карт${z.limit===1?'а':''}`}</em></div><div className="slot">{state[z.key].map(c=><Card key={c.id} c={c} small selected onClick={()=>remove(z.key,c.id)}/>)}</div></div>)}
      <button className="primary" onClick={()=>setState({...state})}><Calculator size={18}/> Рассчитать</button><button className="secondary" onClick={nextZone}>Следующая зона</button><button className="danger" onClick={reset}><RotateCcw size={18}/> Сбросить раздачу</button></section>
    <section className="result panel"><h2>Результат</h2>{res?<><div className="stats"><div><b>{pct(res.win)}</b><span>Выигрыш</span></div><div><b>{pct(res.tie)}</b><span>Ничья</span></div><div><b>{pct(res.lose)}</b><span>Проигрыш</span></div></div><p>Комбинация: <b>{res.hand.name}</b></p><p>Ауты: <b>{outs.length}</b>{outs.length?` — ${outs.map(c=>c.id).join(' ')}`:''}</p><p>Решение: <b>{advice(res,pot,call)}</b></p><p className="muted">Расчёт Monte Carlo: {res.trials.toLocaleString('ru-RU')} симуляций.</p></>:<p>Выбери 2 свои карты.</p>}</section>
    <section className="deck panel"><div className="deckTitle"><Users size={18}/> Выбери карты для зоны: <b>{zones.find(z=>z.key===state.active)?.title}</b></div><div className="cards">{deck.map(c=><Card key={c.id} c={c} disabled={selectedIds.has(c.id)} onClick={addCard}/>)}</div></section>
    <footer>Для обучения и анализа раздач. Не используйте там, где правила игры запрещают подсказчики в реальном времени.</footer>
  </div>
}
createRoot(document.getElementById('root')).render(<App />);
