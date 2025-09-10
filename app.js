
/* V1.12 — Category ▸ Subcategory ▸ Item + lenient JSON import, recurring checkbox. */
const SCREENS=["home","add","ledger","budgets","stats","settings"];
const DB_NAME='colt-app', DB_VERSION=13; let idb;
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=(e)=>{const db=e.target.result;
 if(!db.objectStoreNames.contains('transactions')){const s=db.createObjectStore('transactions',{keyPath:'id',autoIncrement:true});s.createIndex('byDate','date');}
 if(!db.objectStoreNames.contains('meta')) db.createObjectStore('meta',{keyPath:'key'});
 if(!db.objectStoreNames.contains('recurrings')) db.createObjectStore('recurrings',{keyPath:'id',autoIncrement:true});};
 r.onsuccess=()=>{idb=r.result;res(idb)}; r.onerror=()=>rej(r.error)})}
const store=(n,m='readonly')=>idb.transaction([n],m).objectStore(n);
const setMeta=(k,v)=>new Promise((res,rej)=>{const r=store('meta','readwrite').put({key:k,value:v});r.onsuccess=()=>res(true);r.onerror=()=>rej(r.error)});
const getMeta=(k)=>new Promise((res,rej)=>{const r=store('meta').get(k);r.onsuccess=()=>res(r.result?.value);r.onerror=()=>rej(r.error)});
const addTx=(o)=>new Promise((res,rej)=>{const r=store('transactions','readwrite').add(o);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const allTx=()=>new Promise((res,rej)=>{const r=store('transactions').getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>rej(r.error)});
const delTx=(id)=>new Promise((res,rej)=>{const r=store('transactions','readwrite').delete(id);r.onsuccess=()=>res(true);r.onerror=()=>rej(r.error)});
const addRecurring=(o)=>new Promise((res,rej)=>{const r=store('recurrings','readwrite').add(o);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const allRecurring=()=>new Promise((res,rej)=>{const r=store('recurrings').getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>rej(r.error)});
const saveRecurring=(o)=>new Promise((res,rej)=>{const r=store('recurrings','readwrite').put(o);r.onsuccess=()=>res(true);r.onerror=()=>rej(r.error)});
const $=(s)=>document.querySelector(s);
const fmt=(n)=>`$${(Math.round(n*100)/100).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const todayISO=()=>new Date().toISOString().slice(0,10);
const ymKey=(d)=>{const dt=new Date(d);return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`};

// Taxonomy helpers
async function getTax(){return (await getMeta('taxonomy'))||{};}
async function setTax(t){return setMeta('taxonomy',t);}
async function ensureCat(cat){if(!cat) return; const t=await getTax(); if(!t[cat]){t[cat]=[]; await setTax(t);} }
async function ensureSub(cat,sub){if(!cat||!sub) return; const t=await getTax(); const s=new Set(t[cat]||[]); if(!s.has(sub)){s.add(sub); t[cat]=[...s]; await setTax(t);} }
async function listCats(){return Object.keys(await getTax()).sort((a,b)=>a.localeCompare(b));}
async function listSubs(cat){const t=await getTax(); return (t[cat]||[]).slice().sort((a,b)=>a.localeCompare(b));}
function pathLabel(cat,sub){return sub?`${cat} / ${sub}`: (cat||'');}

// Recurring engine (monthly)
function endOfMonth(y,m){ return new Date(y, m+1, 0).getDate(); }
function nextMonthly(from, day){ const d = new Date(from); const y=d.getFullYear(), m=d.getMonth()+1; return new Date(y, m, Math.min(day, endOfMonth(y,m))); }
function firstMonthlyOnOrAfter(day){ const now=new Date(); const eom=endOfMonth(now.getFullYear(),now.getMonth()); const d=new Date(now.getFullYear(),now.getMonth(), Math.min(day,eom)); if(d < new Date(now.toDateString())) return nextMonthly(d, day); return d; }
async function processRecurrings(){
  const list = await allRecurring(); const today = new Date(); today.setHours(0,0,0,0);
  for (const r of list){
    let next = r.nextRunISO ? new Date(r.nextRunISO) : firstMonthlyOnOrAfter(r.day||1);
    next.setHours(0,0,0,0);
    let changed=false;
    while (next <= today){
      await addTx({ type:r.type, amount:Number(r.amount), category:r.category, cat:r.cat||'', sub:r.sub||'', item:r.item||'', date: next.toISOString().slice(0,10), note: (r.note||'') + ' (recurring)' });
      const nx = nextMonthly(next, r.day||1); next = nx; changed=true;
    }
    if (changed){ r.nextRunISO = next.toISOString().slice(0,10); await saveRecurring(r); }
  }
}

// Tabs
function setupTabs(){const screens=SCREENS.map(id=>document.getElementById(id));
  function show(id){screens.forEach(s=>s.classList.toggle('active',s.id===id));document.querySelectorAll('.tabbar button').forEach(b=>b.classList.toggle('active',b.dataset.screen===id));window.scrollTo({top:0,behavior:'instant'})}
  document.querySelectorAll('.tabbar button').forEach(b=>b.addEventListener('click',()=>show(b.dataset.screen)));
  document.body.addEventListener('click',(e)=>{const t=e.target.closest('[data-screen]'); if(!t) return; const s=t.getAttribute('data-screen'); if(SCREENS.includes(s)) show(s);});}

// Renderers
async function renderRecent(){const list=$('#recentList'); if(!list) return; const all=(await allTx()).sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,5); list.innerHTML='';
  for(const t of all){const pos=t.type==='income'; const li=document.createElement('li'); li.innerHTML=`<div><span class="badge">${pathLabel(t.cat||t.category, t.sub)||t.type}</span><div class="meta">${new Date(t.date).toLocaleDateString()}${t.item?` • ${t.item}`:''}</div></div><div><span class="amount mono ${pos?'pos':'neg'}">${pos?'+':'-'}${fmt(Math.abs(t.amount))}</span></div>`; list.append(li);}}
async function renderLedger(){const list=$('#txList'); if(!list) return; list.innerHTML=''; const all=(await allTx()).sort((a,b)=>new Date(b.date)-new Date(a.date));
  for(const t of all){const pos=t.type==='income'; const li=document.createElement('li'); li.innerHTML=`<div><span class="badge">${pathLabel(t.cat||t.category, t.sub)||t.type}</span><div class="meta">${new Date(t.date).toLocaleDateString()}${t.item?` • ${t.item}`:''}${t.note?` • ${t.note}`:''}</div></div><div><span class="amount mono ${pos?'pos':'neg'}">${pos?'+':'-'}${fmt(Math.abs(t.amount))}</span></div>`;
    const del=document.createElement('button'); del.className='ghost'; del.type='button'; del.textContent='✕'; del.style.cssText='grid-column:1 / -1; justify-self:end'; del.onclick=async()=>{await delTx(t.id); renderAll();}; li.append(del); list.append(li);}}
async function renderCatBudgets(){const list=$('#catBudgetsList'); if(!list) return; list.innerHTML=''; const budgets=(await getMeta('catBudgets'))||{}; const spent={}, ym=ymKey(new Date()); const all=await allTx();
  for(const t of all){if(t.type!=='expense'||ymKey(t.date)!==ym) continue; const c=(pathLabel(t.cat||t.category, t.sub)||'').trim(); spent[c]=(spent[c]||0)+Number(t.amount||0)} const cats=Object.keys(budgets).sort((a,b)=>a.localeCompare(b));
  for(const c of cats){const b=Number(budgets[c]||0), s=Number(spent[c]||0); const pct=b>0?Math.round((s/b)*100):0; const li=document.createElement('li'); li.innerHTML=`<div class="badge">${c}</div><div><div class="bar" style="height:6px;background:#1f2937;border-radius:999px;overflow:hidden;"><div class="fill" style="height:6px;width:${Math.min(100,(b?(s/b)*100:0))}%"></div></div><div class="meta">${fmt(s)} / ${fmt(b)} • ${pct}%</div></div>`; list.append(li);}}

// Chart
function drawBars(ctx,labels,values,goal){const W=ctx.canvas.width,H=ctx.canvas.height; ctx.clearRect(0,0,W,H); const css=getComputedStyle(document.documentElement);
  ctx.fillStyle=css.getPropertyValue('--card')||'#111'; ctx.fillRect(0,0,W,H); const pad=12,axis=12,innerW=W-pad*2,innerH=H-pad*2-axis; const maxVal=Math.max(...values,goal||0,10); const barW=Math.max(3.5,innerW/values.length*.7); const step=innerW/values.length;
  ctx.strokeStyle=css.getPropertyValue('--border')||'#1a1a1a'; ctx.lineWidth=1; for(let i=0;i<=2;i++){const y=pad+innerH-(innerH*i/2); ctx.beginPath(); ctx.moveTo(pad,y); ctx.lineTo(W-pad,y); ctx.stroke();}
  if(goal&&goal>0){const y=pad+innerH-(innerH*goal/maxVal); ctx.strokeStyle='#ef4444'; ctx.setLineDash([4,4]); ctx.beginPath(); ctx.moveTo(pad,y); ctx.lineTo(W-pad,y); ctx.stroke(); ctx.setLineDash([]);}
  ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--brand')||'#22c55e';
  values.forEach((v,i)=>{const x=pad+i*step+(step-barW)/2; const h=innerH*(v/maxVal); ctx.fillRect(x,pad+innerH-h,barW,Math.max(2,h));});
  ctx.fillStyle='#9ca3af'; ctx.font='9px -apple-system, Inter, sans-serif'; labels.forEach((lb,i)=>{ if(i%Math.ceil(labels.length/8)!==0) return; ctx.fillText(lb,pad+i*step,H-2);});}
async function drawChart(){const c=document.getElementById('chart'); const ctx=c.getContext('2d'); const all=await allTx(); const now=new Date(); const ym=ymKey(now);
  const days=new Date(now.getFullYear(),now.getMonth()+1,0).getDate(); const vals=Array.from({length:days},()=>0);
  for(const t of all){ if(t.type!=='expense') continue; if(ymKey(t.date)!==ym) continue; vals[new Date(t.date).getDate()-1]+=Number(t.amount||0);} const labels=vals.map((_,i)=>String(i+1)); const spent=vals.reduce((a,b)=>a+b,0);
  const goal=Number(document.getElementById('budgetGoal').value || await getMeta('budgetGoal') || 0); drawBars(ctx,labels,vals,goal); document.getElementById('sumEffective').textContent=fmt(goal||0); document.getElementById('sumSpent').textContent=fmt(spent);}

// Forms
function setupForms(){
  const qf=document.getElementById('quickForm');
  qf.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd=new FormData(qf);
    const obj={ type:fd.get('type'), amount:Number(fd.get('amount')), cat:(fd.get('cat')||'').trim(), sub:(fd.get('sub')||'').trim(), item:(document.getElementById('itemInput').value||'').trim(), date:todayISO(), note:'' };
    if(!obj.amount||obj.amount<=0) return alert('Amount must be > 0');
    obj.category = pathLabel(obj.cat, obj.sub) || obj.cat || '';
    await addTx(obj);
    const autoLearn = document.getElementById('autoLearnToggle')?.checked ?? true;
    if(autoLearn){ if(obj.cat) await ensureCat(obj.cat); if(obj.cat && obj.sub) await ensureSub(obj.cat, obj.sub); }
    if(document.getElementById('recurringCheck').checked){
      const day = new Date().getDate();
      await addRecurring({type:obj.type, amount:obj.amount, category:obj.category, cat:obj.cat||'', sub:obj.sub||'', item:obj.item||'', day, nextRunISO:null, note:''});
    }
    qf.reset(); document.getElementById('itemInput').value=''; document.getElementById('recurringCheck').checked=false;
    await rebuildDatalists(); await renderAll();
  });

  const catForm=document.getElementById('budgetCatForm'); catForm.addEventListener('submit',async(e)=>{
    e.preventDefault(); const fd=new FormData(catForm); const cat=(fd.get('cat')||'').trim(); const amt=Number(fd.get('amt'));
    if(!cat||!amt||amt<=0) return alert('Enter a category and a budget > 0');
    const budgets=(await getMeta('catBudgets'))||{}; budgets[cat]=amt; await setMeta('catBudgets',budgets); catForm.reset(); await renderCatBudgets();
  });

  document.getElementById('budgetGoal').addEventListener('change',async(e)=>{await setMeta('budgetGoal',Number(e.target.value||0)); drawChart();});
  document.getElementById('themeToggle').addEventListener('change',async(e)=>{document.documentElement.dataset.theme=e.target.checked?'light':'dark'; await setMeta('theme',document.documentElement.dataset.theme);});
  document.getElementById('miniToggle').addEventListener('change',async(e)=>{document.documentElement.dataset.ui=e.target.checked?'mini':''; await setMeta('uiMode', document.documentElement.dataset.ui);});

  document.getElementById('addTaxBtn').addEventListener('click', async()=>{
    const cat=document.getElementById('newCat').value.trim(); const sub=document.getElementById('newSub').value.trim();
    if(!cat) return alert('Enter a category'); await ensureCat(cat); if(sub) await ensureSub(cat, sub);
    document.getElementById('newCat').value=''; document.getElementById('newSub').value=''; await rebuildDatalists(); await renderTaxList();
  });

  // JSON Export/Import (robust)
  const io=$('#ioArea');
  function normalizeText(t){ if(!t) return ''; let s=t.replace(/\uFEFF/g,'').trim(); if(s.startsWith('```')){ s=s.replace(/^```[\s\S]*?\n|```$/g,''); } const fb=Math.min(...[s.indexOf('{'),s.indexOf('[')].filter(i=>i>=0)); const lb=Math.max(s.lastIndexOf('}'),s.lastIndexOf(']')); if(fb>0 && lb>fb) s=s.slice(fb,lb+1); s=s.replace(/,\s*([\]\}])/g,'$1'); return s; }
  function parseLenient(text){ const s=normalizeText(text); return JSON.parse(s); }
  $('#exportBtn').addEventListener('click', async()=>{ const data={transactions:await allTx(), meta:(await new Promise(res=>{const r=store('meta').getAll(); r.onsuccess=()=>res(r.result||[]);})), recurrings:await allRecurring(), version: DB_VERSION, exportedAt:new Date().toISOString()}; const json=JSON.stringify(data,null,2); io.value=json; const blob=new Blob([json],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='colt-app-backup.json'; a.click(); URL.revokeObjectURL(a.href); });
  $('#copyBtn').addEventListener('click', async()=>{ try{ await navigator.clipboard.writeText(io.value||''); alert('Copied.'); }catch{ alert('Copy failed.'); } });
  async function importObject(obj){ const tx1=idb.transaction(['transactions','meta','recurrings'],'readwrite'); tx1.objectStore('transactions').clear(); tx1.objectStore('meta').clear(); tx1.objectStore('recurrings').clear(); await new Promise((res,rej)=>{tx1.oncomplete=()=>res(); tx1.onerror=()=>rej(tx1.error);}); const txx=idb.transaction(['transactions','meta','recurrings'],'readwrite'); if(Array.isArray(obj)) (obj).forEach(v=>txx.objectStore('transactions').add(v)); else { (obj.transactions||[]).forEach(v=>txx.objectStore('transactions').add(v)); if(Array.isArray(obj.meta)) (obj.meta).forEach(v=>txx.objectStore('meta').put(v)); else if(obj.meta && typeof obj.meta==='object') Object.keys(obj.meta).forEach(k=>txx.objectStore('meta').put({key:k,value:obj.meta[k]})); (obj.recurrings||[]).forEach(v=>txx.objectStore('recurrings').add(v)); } await new Promise((res,rej)=>{txx.oncomplete=()=>res(); txx.onerror=()=>rej(txx.error);}); }
  $('#importBtn').addEventListener('click', async()=>{ try{ const data=parseLenient(io.value||''); if(!confirm('Replace local data with imported content?')) return; await importObject(data); alert('Imported. Reloading…'); location.reload(); }catch(err){ alert(err.message||'Invalid JSON.'); } });
  const fileInput=$('#importFile'); $('#fileBtn').addEventListener('click',()=>fileInput.click()); fileInput.addEventListener('change', async (e)=>{ const f=e.target.files[0]; if(!f) return; const text=await f.text(); try{ const data=parseLenient(text); if(!confirm('Replace local data with file content?')) return; await importObject(data); alert('Imported from file. Reloading…'); location.reload(); }catch(err){ alert(err.message||'Invalid JSON file.'); } });

  // CSV
  $('#exportCsvBtn').addEventListener('click', async()=>{ const rows=await allTx(); const header='id,type,amount,category,cat,sub,item,date,note\n'; const body=rows.map(r=>[r.id,r.type,r.amount,(r.category||''),(r.cat||''),(r.sub||''),(r.item||'').replace(/[,\n]/g,' '),r.date,(r.note||'').replace(/[,\n]/g,' ')].join(',')).join('\n'); const csv=header+body; io.value=csv; const blob=new Blob([csv],{type:'text/csv'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='colt-app-transactions.csv'; a.click(); URL.revokeObjectURL(a.href); });
  $('#importCsvBtn').addEventListener('click', async()=>{ const text=io.value||''; if(!text.trim()) return alert('Paste CSV first.'); const lines=text.trim().split(/\r?\n/); const fields=lines.shift().split(',').map(s=>s.trim().toLowerCase()); const idx=(k)=>fields.indexOf(k); const tx=idb.transaction(['transactions'],'readwrite'); for(const line of lines){ const cols=line.split(','); const rec={ id:undefined, type:cols[idx('type')]||'expense', amount:Number(cols[idx('amount')]||0), category:cols[idx('category')]||'', cat:cols[idx('cat')]||'', sub:cols[idx('sub')]||'', item:cols[idx('item')]||'', date:cols[idx('date')]||todayISO(), note:cols[idx('note')]||'' }; tx.objectStore('transactions').add(rec);} await new Promise((res,rej)=>{tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error);}); alert('CSV imported.'); renderAll(); });

  // Reset
  $('#resetBtn').addEventListener('click', async()=>{ if(!confirm('Erase all data?')) return; const tx=idb.transaction(['transactions','meta','recurrings'],'readwrite'); tx.objectStore('transactions').clear(); tx.objectStore('meta').clear(); tx.objectStore('recurrings').clear(); await new Promise((res,rej)=>{tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error);}); io.value=''; await renderAll(); alert('Reset done.'); });
}

async function rebuildDatalists(){ const catDL=document.getElementById('catDL'); const subDL=document.getElementById('subDL'); const cats=await listCats(); catDL.innerHTML=cats.map(c=>`<option value="${c}"></option>`).join(''); const catInput=document.querySelector('input[name="cat"]'); async function refreshSubs(){ const c=(catInput.value||'').trim(); const subs=c?await listSubs(c):[]; subDL.innerHTML=subs.map(s=>`<option value="${s}"></option>`).join(''); } catInput?.addEventListener('change',refreshSubs); catInput?.addEventListener('input',refreshSubs); await refreshSubs(); }
async function renderTaxList(){ const ul=document.getElementById('taxList'); if(!ul) return; const t=await getTax(); ul.innerHTML=''; const cats=Object.keys(t).sort((a,b)=>a.localeCompare(b)); for(const c of cats){ const li=document.createElement('li'); const subs=(t[c]||[]).slice().sort((a,b)=>a.localeCompare(b)); li.innerHTML=`<div><span class="badge">${c}</span><div class="meta">${subs.join(', ')||'—'}</div></div><div class="meta">${subs.length} sub</div>`; ul.append(li); } }

async function refreshHome(){ const all=await allTx(); const ym=ymKey(new Date()); let inc=0,exp=0; for(const t of all){ if(ymKey(t.date)!==ym) continue; if(t.type==='income') inc+=Number(t.amount||0); else exp+=Number(t.amount||0);} $('#homeIncome').textContent=fmt(inc); $('#homeExpenses').textContent=fmt(exp); $('#homeNet').textContent=fmt(inc-exp); }
async function renderAll(){ await processRecurrings(); await renderRecent(); await renderLedger(); await renderCatBudgets(); await drawChart(); await refreshHome(); }

function setupSW(){ if('serviceWorker' in navigator){ window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js')); } }
async function initTheme(){ const t=(await getMeta('theme'))||'light'; document.documentElement.dataset.theme=t; const ui=(await getMeta('uiMode'))||'mini'; document.documentElement.dataset.ui=ui; const miniEl=document.getElementById('miniToggle'); if(miniEl) miniEl.checked=(ui==='mini'); const themeEl=document.getElementById('themeToggle'); if(themeEl) themeEl.checked=(t==='light'); }

(async function boot(){ try{ await openDB(); }catch(e){ alert('IndexedDB failed.'); }
  setupTabs(); setupSW(); setupForms(); await initTheme(); await rebuildDatalists(); await renderTaxList(); await renderAll();
})();
