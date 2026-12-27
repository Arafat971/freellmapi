/* CHAT-Pay demo app — state persisted in localStorage only */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const fmt = n => '৳' + Number(n).toFixed(2);
const nowTime = () => new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});

/* ---------- data ---------- */
const COUNTRIES = [
  {code:'+880', name:'Bangladesh', flag:'🇧🇩', rate:1.30},
  {code:'+966', name:'Saudi Arabia', flag:'🇸🇦', rate:2.80},
  {code:'+971', name:'UAE', flag:'🇦🇪', rate:3.20},
  {code:'+974', name:'Qatar', flag:'🇶🇦', rate:3.10},
  {code:'+965', name:'Kuwait', flag:'🇰🇼', rate:3.00},
  {code:'+968', name:'Oman', flag:'🇴🇲', rate:2.90},
  {code:'+973', name:'Bahrain', flag:'🇧🇭', rate:3.00},
  {code:'+60',  name:'Malaysia', flag:'🇲🇾', rate:1.90},
  {code:'+91',  name:'India', flag:'🇮🇳', rate:1.60},
  {code:'+92',  name:'Pakistan', flag:'🇵🇰', rate:2.20},
  {code:'+65',  name:'Singapore', flag:'🇸🇬', rate:2.00},
  {code:'+44',  name:'United Kingdom', flag:'🇬🇧', rate:2.50},
  {code:'+39',  name:'Italy', flag:'🇮🇹', rate:2.40},
  {code:'+1',   name:'USA / Canada', flag:'🇺🇸', rate:1.80},
];
const BD_OPERATORS = [
  [/^018/, 'Robi', 1.35], [/^019/, 'Banglalink', 1.35],
  [/^016/, 'Airtel', 1.35], [/^015/, 'Teletalk', 1.30],
  [/^017/, 'Grameenphone', 1.30], [/^013/, 'Grameenphone', 1.30],
  [/^014/, 'Banglalink', 1.35],
];
const CONTACTS0 = [
  {id:'ma', name:'মা (Ma)', initials:'মা', status:'● online', unread:1, msgs:[
    {from:'them', text:'বাবা, তুমি কেমন আছো? সৌদিতে গরম কেমন?', t:'10:24 AM'},
    {from:'me', text:'আলহামদুলিল্লাহ মা, ভালো আছি। তোমার শরীর কেমন?', t:'10:26 AM'},
    {from:'them', text:'আমি ভালো আছি। গতকাল তোমার ভাই কল দিয়েছিল। তুমিও কল দিও।', t:'10:27 AM'},
  ]},
  {id:'rahim', name:'Rahim Bhai', initials:'R', status:'● last seen recently', unread:1, msgs:[
    {from:'them', text:'Assalamu alaikum! Kalke rate e call dibo, balance ache to?', t:'9:02 AM'},
    {from:'me', text:'Wa alaikum assalam bhai, ha ache. 8tay call korbo InshaAllah.', t:'9:10 AM'},
  ]},
  {id:'care', name:'Customer Care 121', initials:'121', status:'● CHAT-Pay support', unread:0, msgs:[
    {from:'them', text:'Welcome to CHAT-Pay support! কোনো সাহায্য লাগলে এখানে লিখুন, অথবা 121-এ ফ্রি কল করুন।', t:'Yesterday'},
  ]},
  {id:'agent', name:'Karim Store · Agent', initials:'K', status:'● agent', unread:0, msgs:[
    {from:'them', text:'আপনার এলাকার এজেন্ট আমি। নগদে টাকা পাঠালে সাথে সাথে ব্যালেন্স যোগ করে দেব।', t:'Yesterday'},
  ]},
];
const REPLIES = [
  'আচ্ছা ঠিক আছে, বুঝেছি 👍', 'Alhamdulillah, ভালো শুনে খুশি হলাম।',
  'হ্যাঁ, কালকে কথা বলবো ইনশাআল্লাহ।', 'ধন্যবাদ! আর কিছু লাগলে জানাবেন।',
  'ওকে ভাই, নোট করে রাখলাম।', 'আম্মা দোয়া করেন আমার জন্য 🤲',
];
const TUTORIALS = {
  account:{title:'১. অ্যাকাউন্ট কীভাবে খুলবেন', steps:['উপরে Sign in বাটনে চাপ দিন','"Create account" ট্যাব বেছে নিন','আপনার নাম, মোবাইল নম্বর ও পাসওয়ার্ড দিন','হয়ে গেল! সাথে সাথে ৳১০ ওয়েলকাম ব্যালেন্স পাবেন']},
  recharge:{title:'২. বিকাশ/নগদ দিয়ে রিচার্জ', steps:['ফোনের Wallet ট্যাবে যান','bKash, Nagad, Rocket বা Agent Cash বেছে নিন','৳100 / ৳200 / ৳500 / ৳1000 — পরিমাণ সিলেক্ট করুন','Pay now চাপলেই ব্যালেন্স যোগ হয়ে যাবে']},
  call:{title:'৩. বাংলাদেশে কল করা', steps:['Dialer ট্যাবে গিয়ে নম্বর টাইপ করুন (01... দিয়ে শুরু)','স্ক্রিনে রেট ও কত মিনিট কথা বলতে পারবেন দেখুন','সবুজ কল বাটনে চাপ দিন','লাল বাটনে চাপ দিলে কল শেষ — খরচ অটোমেটিক কাটবে']},
  agent:{title:'৪. এজেন্ট হিসেবে আয়', steps:['"এজেন্ট হিসেবে আবেদন" ফরম পূরণ করুন — ফ্রি, কোনো জামানত নেই','আপনার কোড দিয়ে কাস্টমার আনুন','কাস্টমার রিচার্জ করলেই ৫%–১৫% কমিশন পাবেন','৳100 হলেই বিকাশ/নগদ/রকেটে ক্যাশআউট করুন']},
};

/* ---------- state ---------- */
let S;
function loadState(){
  try{ S = JSON.parse(localStorage.getItem('chatpay_v1')) || null; }catch(e){ S = null; }
  if(!S || typeof S.balance !== 'number') S = {
    user:null, balance:10, country:'+880',
    tx:[{label:'Welcome bonus · ওয়েলকাম বোনাস', amt:10, t:'just now'}],
    calls:[], chats:JSON.parse(JSON.stringify(CONTACTS0)),
    payMethod:'bKash', payAmount:500,
  };
  save();
}
function save(){ localStorage.setItem('chatpay_v1', JSON.stringify(S)); }
loadState();

/* ---------- toast ---------- */
let toastTimer;
function toast(html){
  const t = $('#toast'); t.innerHTML = html; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>t.classList.add('hidden'), 3400);
}

/* ---------- tabs ---------- */
function openTab(tab){
  $$('.panel').forEach(p=>p.classList.toggle('active', p.id==='panel-'+tab));
  $$('.bottom-nav button').forEach(b=>b.classList.toggle('active', b.dataset.tab===tab));
  if(tab==='chats'){ updateUnread(); }
}
$$('.bottom-nav button').forEach(b=>b.addEventListener('click',()=>openTab(b.dataset.tab)));
$$('[data-goto-tab]').forEach(b=>b.addEventListener('click',()=>openTab(b.dataset.gotoTab)));
$$('[data-open-tab]').forEach(a=>a.addEventListener('click',()=>openTab(a.dataset.openTab)));

/* ---------- balance UI ---------- */
function renderBalance(){
  $$('.bal').forEach(el=>el.textContent = fmt(S.balance));
  const mins = Math.floor(S.balance / currentRate());
  $('#walletMinutes').textContent = `≈ ${mins} minutes to ${currentCountry().name} at ${fmt(currentRate())}/min`;
  $('#talkTime').textContent = mins + ' min';
}
function addTx(label, amt){
  S.tx.unshift({label, amt, t: nowTime()}); save(); renderTx();
}
function renderTx(){
  const ul = $('#txList');
  ul.innerHTML = S.tx.length ? S.tx.slice(0,8).map(t=>
    `<li><span>${t.label}<small style="display:block;opacity:.75">${t.t}</small></span><span class="${t.amt>=0?'plus':'minus'}">${t.amt>=0?'+':'−'}${fmt(Math.abs(t.amt)).slice(0)}</span></li>`).join('')
    : '<li>No transactions yet</li>';
}

/* ---------- dialer ---------- */
const countrySelect = $('#countrySelect');
countrySelect.innerHTML = COUNTRIES.map(c=>`<option value="${c.code}">${c.flag} ${c.name} ${c.code}</option>`).join('');
countrySelect.value = S.country;
const currentCountry = () => COUNTRIES.find(c=>c.code===countrySelect.value) || COUNTRIES[0];
let dialled = '';

function bdOperator(num){
  const d = num.replace(/\D/g,'').replace(/^880/, '0');
  for(const [re,name,rate] of BD_OPERATORS) if(re.test(d)) return {name, rate};
  return null;
}
function currentRate(){
  if(countrySelect.value==='+880'){ const op = bdOperator(dialled); if(op) return op.rate; }
  return currentCountry().rate;
}
function prettyNumber(n){
  if(!n) return '';
  const digits = n.replace(/[^+\d]/g,'');
  if(countrySelect.value==='+880' && /^0\d/.test(digits)) return digits.replace(/(\d{4})(\d{3})(\d{3})/,'$1-$2-$3');
  return digits.replace(/(\+\d{1,3})(\d{3})(\d{3})(\d*)/, '$1 $2-$3-$4').trim();
}
function renderDial(){
  const el = $('#dialNumber');
  el.textContent = dialled ? prettyNumber(dialled) : 'Enter number';
  el.classList.toggle('placeholder', !dialled);
  const c = currentCountry();
  let meta = `${c.name} · ${fmt(currentRate())}/min`;
  if(c.code==='+880'){ const op = bdOperator(dialled); if(op) meta = `${op.name} · ${fmt(op.rate)}/min (HD route)`; }
  $('#dialMeta').textContent = meta;
  $('#rateNow').textContent = fmt(currentRate()) + '/min';
  renderBalance();
}
const KEYS = [['1',''],['2','ABC'],['3','DEF'],['4','GHI'],['5','JKL'],['6','MNO'],['7','PQRS'],['8','TUV'],['9','WXYZ'],['*',''],['0','+'],['#','']];
$('#keypad').innerHTML = KEYS.map(([k,sub])=>`<button data-key="${k}">${k}${sub?`<small>${sub}</small>`:''}</button>`).join('');
$('#keypad').addEventListener('click', e=>{
  const b = e.target.closest('button'); if(!b) return;
  dialled = (dialled + b.dataset.key).slice(0,16); renderDial();
});
$('#backspaceBtn').addEventListener('click', ()=>{ dialled = dialled.slice(0,-1); renderDial(); });
$('#plusBtn').addEventListener('click', ()=>{ if(!dialled.startsWith('+')){ dialled = '+' + dialled.replace(/^00/,''); renderDial(); }});
countrySelect.addEventListener('change', ()=>{ S.country = countrySelect.value; save(); renderDial(); });

function renderRecent(){
  const ul = $('#recentList');
  $('#recentCount').textContent = S.calls.length ? S.calls.length + ' calls' : '';
  ul.innerHTML = S.calls.length ? S.calls.slice(0,4).map(c=>
    `<li><span>📞 ${c.number}</span><span>${c.dur} · −${fmt(c.cost)}</span></li>`).join('')
    : '<li><span class="muted" style="color:#d6ffe2">No calls yet — make your first call!</span></li>';
}

/* ---------- calling ---------- */
let callTimer=null, callSecs=0, callRate=1.3, calling=false;
function startCall(number){
  if(!number) { toast('আগে একটি নম্বর টাইপ করুন — type a number first 📞'); return; }
  callRate = number === '121' ? 0 : currentRate(); /* 121 customer care is free */
  if(S.balance < callRate){ toast(`ব্যালেন্স কম! Recharge at least ${fmt(callRate)} to call.`); openRecharge(); openTab('wallet'); return; }
  calling = true; callSecs = 0;
  $('#callNumber').textContent = prettyNumber(number);
  $('#callSub').textContent = currentCountry().code==='+880' && bdOperator(number) ? bdOperator(number).name + ' · HD route' : currentCountry().name + ' · HD route';
  $('#callAvatar').textContent = currentCountry().flag;
  $('#callTimer').textContent = '00:00'; $('#callCost').textContent = fmt(0);
  $('#callSub').textContent = 'Connecting…';
  $('#callScreen').classList.remove('hidden');
  setTimeout(()=>{ if(calling) $('#callSub').textContent = 'Connected · HD voice'; }, 1400);
  clearInterval(callTimer);
  callTimer = setInterval(()=>{
    callSecs++;
    const cost = callSecs/60*callRate;
    const mm = String(Math.floor(callSecs/60)).padStart(2,'0'), ss = String(callSecs%60).padStart(2,'0');
    $('#callTimer').textContent = `${mm}:${ss}`;
    $('#callCost').textContent = fmt(Math.min(cost, S.balance));
    if(cost >= S.balance){ endCall(true); }
  }, 1000);
}
function endCall(auto=false){
  if(!calling) return;
  calling = false; clearInterval(callTimer);
  const cost = Math.min(callSecs/60*callRate, S.balance);
  const mm = String(Math.floor(callSecs/60)).padStart(2,'0'), ss = String(callSecs%60).padStart(2,'0');
  S.balance = Math.max(0, S.balance - cost);
  if(callSecs >= 1){
    addTx(`Call to ${prettyNumber(dialled) || dialled} (${mm}:${ss})`, -cost);
    S.calls.unshift({number: prettyNumber(dialled)||dialled, dur:`${mm}:${ss}`, cost:+cost.toFixed(2)});
  }
  save(); renderBalance(); renderRecent();
  $('#callScreen').classList.add('hidden');
  toast(auto ? `ব্যালেন্স শেষ — call ended. Cost <b>${fmt(cost)}</b>` : `Call ended · ${mm}:${ss} · Cost <b>${fmt(cost)}</b>`);
}
$('#callBtn').addEventListener('click', ()=>startCall(dialled || (countrySelect.value==='+880' ? '01712345678' : '')));
$('#endCallBtn').addEventListener('click', ()=>endCall(false));
$('#muteBtn').addEventListener('click', e=>{ e.currentTarget.classList.toggle('on'); toast(e.currentTarget.classList.contains('on')?'Microphone muted 🔇':'Microphone on 🎤'); });
$('#speakerBtn').addEventListener('click', e=>{ e.currentTarget.classList.toggle('on'); toast(e.currentTarget.classList.contains('on')?'Speaker on 🔊':'Speaker off'); });
$('#videoBtn').addEventListener('click', e=>{ e.currentTarget.classList.toggle('on'); toast(e.currentTarget.classList.contains('on')?'Call on hold ⏸':'Call resumed'); });

/* ---------- wallet / recharge ---------- */
function openRecharge(){
  $('#rechargeTitle').textContent = `Add money via ${S.payMethod}`;
  $('#rechargeSub').textContent = `Selected: ${S.payMethod} · ${fmt(S.payAmount)}`;
  $$('#rechargeAmounts button').forEach(b=>b.classList.toggle('selected', +b.dataset.amt===S.payAmount));
  $('#rechargeOverlay').classList.remove('hidden');
}
$$('.pay-method').forEach(b=>b.addEventListener('click', ()=>{
  S.payMethod = b.dataset.method; save();
  $$('.pay-method').forEach(x=>x.classList.toggle('selected', x===b));
  openRecharge();
}));
$$('#amountRow button').forEach(b=>b.addEventListener('click', ()=>{ S.payAmount = +b.dataset.amt; save(); openRecharge(); }));
$$('#rechargeAmounts button').forEach(b=>b.addEventListener('click', ()=>{
  S.payAmount = +b.dataset.amt; save();
  $$('#rechargeAmounts button').forEach(x=>x.classList.toggle('selected', x===b));
  $('#rechargeSub').textContent = `Selected: ${S.payMethod} · ${fmt(S.payAmount)}`;
}));
$('#rechargeConfirm').addEventListener('click', ()=>{
  const custom = parseFloat($('#rechargeCustom').value);
  const amt = custom > 0 ? custom : S.payAmount;
  if(!amt || amt < 10){ toast('সর্বনিম্ন রিচার্জ ৳10 — minimum ৳10'); return; }
  S.balance += amt; addTx(`Recharge via ${S.payMethod}`, amt); save();
  $('#rechargeOverlay').classList.add('hidden'); $('#rechargeCustom').value='';
  renderBalance(); renderTx();
  toast(`✅ ${fmt(amt)} added via ${S.payMethod} · New balance <b>${fmt(S.balance)}</b>`);
});

/* ---------- rates ---------- */
function rateRow(c, forPhone){
  const mins = Math.floor(500/c.rate);
  if(forPhone) return `<li><span class="flag">${c.flag}</span><span class="grow"><b>${c.name}</b><small>${c.code} · ৳500 = ${mins} min</small></span><b>${fmt(c.rate)}/min</b><button class="rcall" data-code="${c.code}">Call</button></li>`;
  return `<tr><td>${c.flag} <b>${c.name}</b></td><td>${c.code}</td><td><span class="rate-pill">${fmt(c.rate)}/min</span></td><td>${mins} minutes</td><td><button class="btn btn-green" data-code="${c.code}">📞 Call</button></td></tr>`;
}
function renderRates(q=''){
  const list = COUNTRIES.filter(c=>(c.name+c.code).toLowerCase().includes(q.toLowerCase()));
  $('#rateListPhone').innerHTML = list.map(c=>rateRow(c,true)).join('') || '<li>No country found</li>';
  $('#rateTableBody').innerHTML = list.map(c=>rateRow(c,false)).join('');
}
document.addEventListener('click', e=>{
  const b = e.target.closest('[data-code]'); if(!b) return;
  countrySelect.value = b.dataset.code; S.country = b.dataset.code; save();
  openTab('dialer'); renderDial();
  document.getElementById('app').scrollIntoView({behavior:'smooth'});
  toast(`Calling ${currentCountry().flag} ${currentCountry().name} · ${fmt(currentRate())}/min`);
});
$('#rateSearchPhone').addEventListener('input', e=>renderRates(e.target.value));
$('#rateSearchPage').addEventListener('input', e=>renderRates(e.target.value));

/* ---------- chats ---------- */
let activeChat = null;
function lastMsg(c){ return c.msgs[c.msgs.length-1]; }
function updateUnread(){
  const n = S.chats.reduce((a,c)=>a+c.unread,0);
  $('#unreadBadge').textContent = n ? n + ' new' : 'All read';
  $('#chatDot').style.display = n ? 'block' : 'none';
}
function renderChatList(q=''){
  const list = S.chats.filter(c=>c.name.toLowerCase().includes(q.toLowerCase()));
  $('#chatList').innerHTML = list.map(c=>{
    const m = lastMsg(c);
    return `<li class="chat-item" data-chat="${c.id}">
      <div class="avatar">${c.initials}</div>
      <div class="grow"><b>${c.name}</b><small>${m?m.text:''}</small></div>
      <div><div class="time">${m?m.t:''}</div>${c.unread?`<span class="unread">${c.unread}</span>`:''}</div></li>`;
  }).join('') || '<li style="padding:1rem">No chats found</li>';
  updateUnread();
}
$('#chatSearch').addEventListener('input', e=>renderChatList(e.target.value));
$('#chatList').addEventListener('click', e=>{
  const li = e.target.closest('[data-chat]'); if(!li) return;
  openThread(li.dataset.chat);
});
function openThread(id){
  activeChat = S.chats.find(c=>c.id===id); if(!activeChat) return;
  activeChat.unread = 0; save();
  $('#threadAvatar').textContent = activeChat.initials;
  $('#threadName').textContent = activeChat.name;
  $('#threadStatus').textContent = activeChat.status;
  $('#chatListView').classList.add('hidden');
  $('#chatThreadView').classList.remove('hidden');
  renderThread(); renderChatList();
}
function renderThread(){
  $('#threadMsgs').innerHTML = activeChat.msgs.map(m=>
    `<div class="msg ${m.from}">${m.text}<small>${m.t}</small></div>`).join('');
  const box = $('#threadMsgs'); box.scrollTop = box.scrollHeight;
}
$('#threadBack').addEventListener('click', ()=>{
  $('#chatThreadView').classList.add('hidden'); $('#chatListView').classList.remove('hidden');
  activeChat = null; renderChatList();
});
$('#threadCall').addEventListener('click', ()=>{
  if(activeChat && activeChat.id==='ma'){ dialled = '01712345678'; countrySelect.value='+880'; renderDial(); openTab('dialer'); startCall(dialled); }
  else if(activeChat && activeChat.id==='care'){ dialled='121'; countrySelect.value='+880'; renderDial(); openTab('dialer'); startCall('121'); }
  else { toast('📞 Voice calls to this contact are free in CHAT-Pay — demo: opening dialer'); openTab('dialer'); }
});
$('#threadForm').addEventListener('submit', e=>{
  e.preventDefault();
  const text = $('#threadText').value.trim(); if(!text || !activeChat) return;
  activeChat.msgs.push({from:'me', text, t:nowTime()});
  $('#threadText').value=''; renderThread(); save();
  const chatId = activeChat.id;
  setTimeout(()=>{
    const c = S.chats.find(x=>x.id===chatId); if(!c) return;
    const reply = chatId==='care' && /price|rate|দাম|রেট/i.test(text)
      ? 'Bangladesh-এ কল মাত্র ৳1.30/min থেকে। Wallet থেকে রিচার্জ করুন, তারপর Dialer থেকে কল করুন। সাহায্য লাগলে 121-এ ফ্রি কল করুন।'
      : REPLIES[Math.floor(Math.random()*REPLIES.length)];
    c.msgs.push({from:'them', text:reply, t:nowTime()});
    if(activeChat && activeChat.id===chatId) renderThread(); else { c.unread++; }
    save(); renderChatList();
  }, 1100);
});
$('#careCard').addEventListener('click', ()=>{
  dialled='121'; countrySelect.value='+880'; renderDial(); openTab('dialer');
  document.getElementById('app').scrollIntoView({behavior:'smooth'});
  toast('🎧 Customer care 121 — press the green call button (free!)');
});

/* ---------- auth ---------- */
let authMode = 'login';
function setAuthMode(m){
  authMode = m;
  $('#authTabLogin').classList.toggle('active', m==='login');
  $('#authTabRegister').classList.toggle('active', m==='register');
  $('#nameField').classList.toggle('hidden', m==='login');
  $('#authTitle').textContent = m==='login' ? 'Welcome back' : 'Create your account';
  $('#authSub').textContent = m==='login' ? 'Sign in to your wallet, rates and call history.' : 'Start calling any country at wholesale-backed rates. Get ৳10 free!';
  $('#authSubmit').textContent = m==='login' ? 'Sign in' : 'Create account — get ৳10 free';
}
$('#authBtn').addEventListener('click', ()=>{
  if(S.user){ toast(`👋 Signed in as <b>${S.user.name}</b> · Balance ${fmt(S.balance)}`); return; }
  $('#authOverlay').classList.remove('hidden');
});
$('#authTabLogin').addEventListener('click', ()=>setAuthMode('login'));
$('#authTabRegister').addEventListener('click', ()=>setAuthMode('register'));
$('#authSwitch').addEventListener('click', ()=>setAuthMode(authMode==='login'?'register':'login'));
$('#getFreeBtn').addEventListener('click', ()=>{ setAuthMode('register'); $('#authOverlay').classList.remove('hidden'); });
function renderUser(){
  const hu = $('#headerUser');
  if(S.user){ hu.textContent = '👋 ' + S.user.name.split(' ')[0]; hu.classList.remove('hidden'); $('#authBtn').textContent = fmt(S.balance); }
  else { hu.classList.add('hidden'); $('#authBtn').textContent = 'Sign in'; }
}
$('#authForm').addEventListener('submit', e=>{
  e.preventDefault();
  const phone = $('#authPhone').value.trim();
  const name = $('#authName').value.trim() || ('User ' + phone.slice(-4));
  const isNew = authMode==='register' && (!S.user || S.user.phone!==phone);
  S.user = {name, phone};
  if(isNew){ S.balance += 10; addTx('Welcome bonus · ওয়েলকাম বোনাস', 10); }
  save(); renderUser(); renderBalance(); renderTx();
  $('#authOverlay').classList.add('hidden');
  toast(isNew ? `🎉 Welcome, <b>${name}</b>! ৳10 free balance added.` : `👋 Welcome back, <b>${name}</b>!`);
});

/* ---------- agent ---------- */
const COMMISSION = {A:['নিজের কাস্টমারকে আপনি রিচার্জ দিলে',15], B:['অন্য এজেন্ট রিচার্জ দিলে — আপনি কাস্টমারের মালিক',5], C:['কাস্টমার নিজে বিকাশ/নগদে রিচার্জ করলে — আপনি মালিক',10], D:['সাব-রিসেলার রেফার করলে আজীবন',3]};
function renderCalc(){
  const amt = Math.max(0, parseFloat($('#calcAmount').value)||0);
  const [label, pct] = COMMISSION[$('#calcScenario').value];
  $('#calcOut').textContent = fmt(amt*pct/100);
  $('#calcScenario').nextElementSibling;
  return {amt,pct,label};
}
$('#calcAmount').addEventListener('input', renderCalc);
$('#calcScenario').addEventListener('change', renderCalc);
$('#applyAgentBtn').addEventListener('click', ()=>$('#agentOverlay').classList.remove('hidden'));
$('#agentForm').addEventListener('submit', e=>{
  e.preventDefault();
  const name = $('#agentName').value.trim();
  $('#agentOverlay').classList.add('hidden'); e.target.reset();
  toast(`✅ ধন্যবাদ <b>${name}</b>! আপনার এজেন্ট আবেদন জমা হয়েছে — আমাদের টিম যাচাই করে জানাবে।`);
});

/* ---------- tutorials / modals ---------- */
function openTutorial(key='account'){
  const t = TUTORIALS[key] || TUTORIALS.account;
  $('#tutTitle').textContent = t.title;
  $('#tutSteps').innerHTML = t.steps.map(s=>`<li>${s}</li>`).join('');
  $('#tutorialOverlay').classList.remove('hidden');
}
$('#tutorialBtn').addEventListener('click', ()=>openTutorial('account'));
$('#tutorialBtnTop').addEventListener('click', ()=>openTutorial('account'));
$$('[data-tut]').forEach(b=>b.addEventListener('click', ()=>openTutorial(b.dataset.tut)));
$$('[data-open-tutorial]').forEach(b=>b.addEventListener('click', ()=>openTutorial('account')));
$('#termsBtn').addEventListener('click', ()=>$('#termsOverlay').classList.remove('hidden'));
$$('[data-close]').forEach(b=>b.addEventListener('click', ()=>document.getElementById(b.dataset.close).classList.add('hidden')));
$$('.overlay').forEach(o=>o.addEventListener('click', e=>{ if(e.target===o) o.classList.add('hidden'); }));

/* ---------- language toggle ---------- */
function setLang(lang){
  $('#langEn').classList.toggle('active', lang==='en');
  $('#langBn').classList.toggle('active', lang==='bn');
  document.documentElement.lang = lang;
  $$('[data-en]').forEach(el=>{ el.innerHTML = lang==='bn' ? el.dataset.bn : el.dataset.en; });
}
$('#langEn').addEventListener('click', ()=>setLang('en'));
$('#langBn').addEventListener('click', ()=>setLang('bn'));

/* ---------- misc ---------- */
$('#burger').addEventListener('click', ()=>$('#mainNav').classList.toggle('open'));
const MARQUEE = ['🇧🇩 Bangladesh ৳1.30/min','Grameenphone','Robi','Banglalink','Teletalk','Airtel','🇸🇦 Saudi Arabia','🇦🇪 UAE','🇶🇦 Qatar','🇰🇼 Kuwait','🇴🇲 Oman','🇲🇾 Malaysia','🇧🇭 Bahrain','🇮🇳 India'];
$('#marqueeTrack').innerHTML = [...MARQUEE, ...MARQUEE].map(m=>`<span>${m}</span>`).join('');

/* ---------- init ---------- */
$$('.pay-method').forEach(x=>x.classList.toggle('selected', x.dataset.method===S.payMethod));
renderDial(); renderBalance(); renderTx(); renderRecent(); renderRates(); renderChatList(); renderCalc(); renderUser(); updateUnread();
