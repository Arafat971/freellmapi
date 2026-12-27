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
  /* migrations for features added later */
  S.contacts = S.contacts || [
    {name:'মা (Ma)', number:'01712345678', chatId:'ma'},
    {name:'Rahim Bhai', number:'+966501234567', chatId:'rahim'},
    {name:'Baba (বাবা)', number:'01812345678'},
    {name:'Karim Store · Agent', number:'01912345678', chatId:'agent'},
    {name:'Customer Care 121', number:'121', chatId:'care'},
  ];
  if(typeof S.packMins !== 'number'){ S.packMins = 0; S.packCode = '+880'; S.packLabel = ''; }
  if(S.txnPin === undefined) S.txnPin = null;
  if(S.referralClaimed === undefined) S.referralClaimed = false;
  if(S.notifSeen === undefined) S.notifSeen = false;
  /* favorites / promo / currency / ads / profile / lang */
  S.contacts.forEach((c,i)=>{ if(c.fav === undefined) c.fav = (i===0 || i===2); });
  if(!Array.isArray(S.usedPromos)) S.usedPromos = [];
  if(!S.currency) S.currency = 'BDT';
  if(!S.lang) S.lang = 'en';
  if(typeof S.adsWatched !== 'number') S.adsWatched = 0;
  if(typeof S.refClaimedAmt !== 'number') S.refClaimedAmt = S.referralClaimed ? 10 : 0;
  if(S.user && S.user.photo === undefined) S.user.photo = null;
  if(!S.agent){
    S.agent = {
      joined:false, code:null, name:'', area:'', businessBalance:180,
      customers:[
        {name:'Rahim Uddin', phone:'+966501234567', area:'Jeddah, Saudi Arabia', joined:'Jan 2026', recharge:2450, earned:245, last:'Today'},
        {name:'Fatema Khatun', phone:'01712345678', area:'Dhaka, Bangladesh', joined:'Feb 2026', recharge:1800, earned:180, last:'Yesterday'},
        {name:'Jasim Uddin', phone:'+966553344556', area:'Riyadh, Saudi Arabia', joined:'Jan 2026', recharge:3200, earned:320, last:'Today'},
        {name:'Sumon Ali', phone:'01898765432', area:'Chattogram, Bangladesh', joined:'Mar 2026', recharge:1200, earned:120, last:'Yesterday'},
        {name:'Sharmin Akter', phone:'01987654321', area:'Sylhet, Bangladesh', joined:'Apr 2026', recharge:850, earned:85, last:'3 days ago'},
        {name:'Mamun Hossain', phone:'+971506677889', area:'Dubai, UAE', joined:'Feb 2026', recharge:1500, earned:150, last:'2 days ago'},
      ],
      subs:[
        {name:'Karim Store', phone:'+966544332211', area:'Jeddah, Saudi Arabia', code:'CPSUB-2211', joined:'Mar 2026', recharge:5400, youEarned:162, customers:14, status:'Active'},
        {name:'Rina Telecom', phone:'01733445566', area:'Chattogram, Bangladesh', code:'CPSUB-5566', joined:'Apr 2026', recharge:3100, youEarned:93, customers:9, status:'Active'},
        {name:'Hasan Agent', phone:'+971521112233', area:'Dubai, UAE', code:'CPSUB-2233', joined:'May 2026', recharge:7600, youEarned:228, customers:21, status:'Active'},
      ],
      ledger:[
        {label:'Rahim Uddin recharge ৳500 · C 10%', amt:50, when:'Today'},
        {label:'Jasim Uddin recharge ৳300 · A 15%', amt:45, when:'Today'},
        {label:'Karim Store sub-recharge · D 3%', amt:30, when:'Today'},
        {label:'Fatema Khatun recharge ৳400 · C 10%', amt:40, when:'Yesterday'},
        {label:'Sumon Ali recharge ৳250 · C 10%', amt:25, when:'Yesterday'},
        {label:'Mamun Hossain recharge ৳200 · A 15%', amt:30, when:'2 days ago'},
      ],
      cashouts:[
        {amt:500, method:'bKash', number:'01712-345678', when:'Last month', status:'Paid ✅'},
      ],
    };
  }
  if(!S._voiceSeeded){
    const ma = S.chats.find(c=>c.id==='ma');
    if(ma && !ma.msgs.some(m=>m.voice)) ma.msgs.push({from:'them', voice:12, t:'10:28 AM'});
    S._voiceSeeded = true;
  }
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
  if(tab==='calls' && typeof renderCalls==='function') renderCalls();
  if(tab==='contacts' && typeof renderContacts==='function') renderContacts($('#contactSearch')?.value||'');
}
$$('.bottom-nav button').forEach(b=>b.addEventListener('click',()=>openTab(b.dataset.tab)));
$$('[data-goto-tab]').forEach(b=>b.addEventListener('click',()=>openTab(b.dataset.gotoTab)));
$$('[data-open-tab]').forEach(a=>a.addEventListener('click',()=>openTab(a.dataset.openTab)));

/* ---------- balance UI ---------- */
function packMinsFor(code){
  return (S.packMins > 0 && S.packCode === code) ? Math.floor(S.packMins) : 0;
}
function renderBalance(){
  $$('.bal').forEach(el=>el.textContent = fmt(S.balance));
  const rate = currentRate();
  const mins = Math.floor(S.balance / rate);
  const pack = packMinsFor(countrySelect.value);
  $('#walletMinutes').textContent = `≈ ${mins + pack} minutes to ${currentCountry().name} at ${fmt(rate)}/min`;
  $('#talkTime').textContent = (mins + pack) + ' min';
  const wp = $('#walletPack');
  if(wp) wp.textContent = pack > 0 ? `📦 Active pack: ${S.packLabel} · ${pack} min left` : '';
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
  if(S.balance < callRate && packMinsFor(countrySelect.value) <= 0){ toast(`ব্যালেন্স কম! Recharge at least ${fmt(callRate)} to call.`); openRecharge(); openTab('wallet'); return; }
  calling = true; callSecs = 0;
  const packAtStart = packMinsFor(countrySelect.value);
  $('#callNumber').textContent = prettyNumber(number);
  $('#callSub').textContent = currentCountry().code==='+880' && bdOperator(number) ? bdOperator(number).name + ' · HD route' : currentCountry().name + ' · HD route';
  $('#callAvatar').textContent = currentCountry().flag;
  $('#callTimer').textContent = '00:00'; $('#callCost').textContent = fmt(0);
  $('#callSub').textContent = 'Connecting…';
  $('#callScreen').classList.remove('hidden');
  /* Real SIP call (FreeSWITCH WebRTC) when explicitly enabled — see sip-call.js.
     Demo simulation below still runs as UI timer fallback; CDR billing is server-side. */
  if(window.ChatPaySip && window.ChatPaySip.enabled()){
    window.ChatPaySip.start(number, {
      onConnected: ()=>{ if(calling) $('#callSub').textContent = 'Connected · HD voice (real SIP)'; },
      onEnded: ()=>{ if(calling) endCall(true); },
      onFailed: (e)=>{ if(calling) toast('Real SIP failed — demo mode: ' + e.message); }
    });
  }
  setTimeout(()=>{ if(calling) $('#callSub').textContent = 'Connected · HD voice'; }, 1400);
  clearInterval(callTimer);
  callTimer = setInterval(()=>{
    callSecs++;
    const cost = Math.max(0, callSecs/60 - packAtStart) * callRate;
    const mm = String(Math.floor(callSecs/60)).padStart(2,'0'), ss = String(callSecs%60).padStart(2,'0');
    $('#callTimer').textContent = `${mm}:${ss}`;
    $('#callCost').textContent = (packAtStart > 0 && callSecs/60 <= packAtStart)
      ? `Pack · ${Math.max(0, packAtStart - callSecs/60).toFixed(1)} min left`
      : fmt(Math.min(cost, S.balance));
    if(cost >= S.balance && packAtStart <= 0){ endCall(true); }
    if(cost >= S.balance && packAtStart > 0 && callSecs/60 > packAtStart){ endCall(true); }
  }, 1000);
}
function endCall(auto=false){
  if(!calling){ /* incoming app call not yet accepted — red button = decline */
    if(window.ChatPayWebRTC && window.ChatPayWebRTC.isBusy()){ window.ChatPayWebRTC.decline(); window.ChatPayWebRTC.hangup(); }
    $('#callScreen').classList.add('hidden'); $('#acceptCallBtn')?.classList.add('hidden');
    return;
  }
  calling = false; clearInterval(callTimer);
  $('#acceptCallBtn')?.classList.add('hidden');
  if(window.ChatPaySip) window.ChatPaySip.hangup(); /* no-op unless a real SIP session exists */
  if(window.ChatPayWebRTC) window.ChatPayWebRTC.hangup(); /* no-op unless a WebRTC call is active */
  const durationMin = callSecs/60;
  let cost = durationMin * callRate;
  let fromPack = 0;
  if(callRate > 0 && S.packCode === countrySelect.value && S.packMins > 0){
    fromPack = Math.min(S.packMins, durationMin);
    S.packMins = +(S.packMins - fromPack).toFixed(2);
    cost = (durationMin - fromPack) * callRate;
  }
  cost = Math.min(cost, S.balance);
  const mm = String(Math.floor(callSecs/60)).padStart(2,'0'), ss = String(callSecs%60).padStart(2,'0');
  S.balance = Math.max(0, S.balance - cost);
  if(callSecs >= 1){
    if(cost > 0.001) addTx(`Call to ${prettyNumber(dialled) || dialled} (${mm}:${ss})`, -cost);
    else if(fromPack > 0) addTx(`📦 Pack minutes used (${mm}:${ss})`, 0);
    S.calls.unshift({number: prettyNumber(dialled)||dialled, raw:dialled, dur:`${mm}:${ss}`, cost:+cost.toFixed(2), t:new Date().toLocaleString([], {month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'})});
  }
  save(); renderBalance(); renderRecent(); renderCalls();
  $('#callScreen').classList.add('hidden');
  const packNote = fromPack > 0 ? ` · 📦 ${fromPack.toFixed(1)} min from pack` : '';
  toast(auto ? `ব্যালেন্স/প্যাক শেষ — call ended. Cost <b>${fmt(cost)}</b>${packNote}` : `Call ended · ${mm}:${ss} · Cost <b>${fmt(cost)}</b>${packNote}`);
}
/* ---------- free app-to-app WebRTC calls (webrtc-call.js) ---------- */
let appCallPeer = null;
function showAppCallScreen(label, sub){
  $('#callNumber').textContent = label;
  $('#callSub').textContent = sub;
  $('#callAvatar').textContent = '📲';
  $('#callTimer').textContent = '00:00';
  $('#callCost').textContent = 'FREE';
  $('#callScreen').classList.remove('hidden');
}
function startAppTimer(){
  callSecs = 0; clearInterval(callTimer);
  callTimer = setInterval(()=>{
    callSecs++;
    const mm = String(Math.floor(callSecs/60)).padStart(2,'0'), ss = String(callSecs%60).padStart(2,'0');
    $('#callTimer').textContent = `${mm}:${ss}`;
    $('#callCost').textContent = 'FREE';
  }, 1000);
}
function appCallHooks(){
  return {
    onConnected: ()=>{ if(calling) $('#callSub').textContent = 'Connected · Free App Call 📲'; },
    onRemoteEnd: ()=>{ if(calling) endCall(true); },
    onFailed: (e)=>{ toast('App call failed: ' + e.message); if(calling) endCall(true); },
  };
}
function startAppCall(){
  if(!window.ChatPayWebRTC){ toast('App call এখনো load হয়নি — page reload করুন'); return; }
  const to = ($('#appPeerInput')?.value || '').trim().toUpperCase();
  if(!/^CP-[A-Z0-9]{4,8}$/.test(to)){ toast('সঠিক CHAT-Pay ID দিন (CP-XXXXXX)'); return; }
  if(to === window.ChatPayWebRTC.myId()){ toast('নিজেকে কল করা যাবে না 😅'); return; }
  appCallPeer = to; dialled = to; calling = true; callRate = 0;
  showAppCallScreen(to, 'Calling… বন্ধুর app-ও খোলা থাকতে হবে');
  startAppTimer();
  window.ChatPayWebRTC.call(to, appCallHooks());
}
function incomingAppCall(from){
  appCallPeer = from; dialled = from;
  showAppCallScreen(from, 'Incoming App Call… 📲');
  $('#acceptCallBtn').classList.remove('hidden');
}
$('#appCallBtn')?.addEventListener('click', startAppCall);
$('#acceptCallBtn')?.addEventListener('click', async ()=>{
  $('#acceptCallBtn').classList.add('hidden');
  calling = true; callRate = 0;
  $('#callSub').textContent = 'Connecting…';
  startAppTimer();
  await window.ChatPayWebRTC.accept(appCallHooks());
});
if(window.ChatPayWebRTC){
  const el = $('#myPeerId'); if(el) el.textContent = window.ChatPayWebRTC.myId();
  window.ChatPayWebRTC.init({ onIncoming: (from)=>incomingAppCall(from) }).catch(e=>console.warn('[webrtc] init failed', e));
}
$('#callBtn').addEventListener('click', ()=>startCall(dialled || (countrySelect.value==='+880' ? '01712345678' : '')));
$('#endCallBtn').addEventListener('click', ()=>endCall(false));
$('#muteBtn').addEventListener('click', e=>{ e.currentTarget.classList.toggle('on'); if(window.ChatPayWebRTC) window.ChatPayWebRTC.setMuted(e.currentTarget.classList.contains('on')); toast(e.currentTarget.classList.contains('on')?'Microphone muted 🔇':'Microphone on 🎤'); });
$('#speakerBtn').addEventListener('click', e=>{ e.currentTarget.classList.toggle('on'); toast(e.currentTarget.classList.contains('on')?'Speaker on 🔊':'Speaker off'); });
$('#videoBtn').addEventListener('click', e=>{ e.currentTarget.classList.toggle('on'); toast(e.currentTarget.classList.contains('on')?'Call on hold ⏸':'Call resumed'); });

/* ---------- calls, contacts, more & sub-screens ---------- */
const PACKAGES = [
  {id:'bd30', flag:'🇧🇩', name:'Bangladesh 30 min', mins:30, price:35, code:'+880', note:'৳1.17/min · Starter'},
  {id:'bd100', flag:'🇧🇩', name:'Bangladesh 100 min', mins:100, price:110, code:'+880', note:'৳1.10/min · Popular'},
  {id:'bd400', flag:'🇧🇩', name:'Bangladesh 400 min', mins:400, price:480, code:'+880', note:'৳1.20/min · ৳500-এর কমে বেস্ট'},
  {id:'bd500', flag:'🇧🇩', name:'Bangladesh 500 min', mins:500, price:500, code:'+880', note:'৳1.00/min · Best value'},
  {id:'sa100', flag:'🇸🇦', name:'Saudi Arabia 100 min', mins:100, price:240, code:'+966', note:'৳2.40/min'},
  {id:'ae100', flag:'🇦🇪', name:'UAE 100 min', mins:100, price:280, code:'+971', note:'৳2.80/min'},
  {id:'in200', flag:'🇮🇳', name:'India 200 min', mins:200, price:280, code:'+91', note:'৳1.40/min'},
];
let subName = null, adTimer = null;
let addMoneyMode = 'manual', addMoneyMethod = 'Bangla QR', instantAmt = 500;
const MANUAL_NUMBERS = {'bKash':'01700-000000 (Demo)', 'Nagad':'01700-000000 (Demo)', 'Rocket':'01700-000000 (Demo)'};

function renderBell(){ const b = $('#bellBadge'); if(b) b.style.display = S.notifSeen ? 'none' : 'grid'; }
function stopAd(){ if(adTimer){ clearInterval(adTimer); adTimer = null; } }
function openSub(name){
  stopAd(); subName = name;
  $('#subScreen').classList.remove('hidden');
  renderSub();
}
function closeSub(){ stopAd(); subName = null; $('#subScreen').classList.add('hidden'); }
$('#subBack')?.addEventListener('click', closeSub);
$('#bellBtn')?.addEventListener('click', ()=>openSub('notifications'));
$('#tutorialBanner')?.addEventListener('click', ()=>openTutorial('account'));
$('#moreTutorialBtn')?.addEventListener('click', ()=>openTutorial('account'));
$('#moreAgentBtn')?.addEventListener('click', ()=>openSub('agentdash'));
$('#openAgentDashBtn')?.addEventListener('click', ()=>{ document.getElementById('app').scrollIntoView({behavior:'smooth'}); setTimeout(()=>openSub('agentdash'), 350); });
function joinAgent(name, phone, area){
  S.agent.joined = true;
  S.agent.name = name || S.agent.name || 'Agent';
  S.agent.area = area || S.agent.area || '';
  if(!S.agent.code) S.agent.code = 'CPAGT-' + (String(phone||'').replace(/\D/g,'').slice(-4) || '1000');
  save();
}
function agentTotals(){
  const custEarned = S.agent.customers.reduce((a,c)=>a+(c.earned||0),0);
  const subEarned = S.agent.subs.reduce((a,c)=>a+(c.youEarned||0),0);
  const today = S.agent.ledger.filter(l=>l.when==='Today').reduce((a,l)=>a+l.amt,0);
  return {custEarned, subEarned, total:custEarned+subEarned, today};
}
$$('[data-sub]').forEach(b=>b.addEventListener('click', ()=>openSub(b.dataset.sub)));

function subCard(inner){ return `<div class="sub-card">${inner}</div>`; }
function txListHtml(limit){
  return `<ul class="tx-list tx-big" style="color:#fff">${S.tx.slice(0,limit||20).map(t=>`<li><span>${t.label}<small style="display:block;opacity:.75">${t.t} · ${t.amt===0?'Pack':'Balance'}</small></span><span class="${t.amt>=0?'plus':'minus'}">${t.amt===0?'—':(t.amt>=0?'+':'−')+fmt(Math.abs(t.amt))}</span></li>`).join('') || '<li>No transactions yet</li>'}</ul>`;
}
function copyText(txt, msg){
  const done = ()=>toast(msg || 'Copied ✅');
  if(navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).then(done).catch(done); else done();
}
function credit(amount, label){
  S.balance += amount; addTx(label, amount); save();
  renderBalance(); renderTx(); renderUser();
}

function renderSub(){
  const title = $('#subTitle'), body = $('#subBody');
  if(subName==='walletmain'){
    title.textContent = 'Wallet';
    body.innerHTML = subCard(`<small class="muted">Calling balance</small><div style="font-size:2rem;font-weight:900;color:var(--dark)"> ${fmt(S.balance)}</div><p>${S.packMins>0?`📦 ${S.packLabel} · ${Math.floor(S.packMins)} min left`:'No active package — buy a minute pack and save!'}</p>`)
      + `<button class="sub-btn" id="subAddMoney">➕ Add Money</button><button class="sub-btn yellow" id="subPackages">📦 Buy Package</button>`
      + `<h4 style="color:#fff;margin:.8rem 0 .4rem">Recent transactions</h4>` + txListHtml(5);
    $('#subAddMoney').onclick = ()=>openSub('addmoney');
    $('#subPackages').onclick = ()=>openSub('packages');
  }
  else if(subName==='transactions'){
    title.textContent = 'Transactions';
    body.innerHTML = subCard(`<p>রিচার্জ ও হিসাব — every recharge, call charge, package and reward.</p>`) + txListHtml(30);
  }
  else if(subName==='packages'){
    title.textContent = 'Packages';
    const active = S.packMins>0 ? subCard(`<h4>📦 Active: ${S.packLabel}</h4><p>${Math.floor(S.packMins)} minutes remaining · ${S.packCode}</p>`) : '';
    body.innerHTML = active + PACKAGES.map(p=>`
      <div class="pack-row"><span style="font-size:1.7rem">${p.flag}</span>
      <span class="grow"><b>${p.name}</b><small>${p.note}</small><small>Price <b>${fmt(p.price)}</b></small></span>
      <button class="pack-buy" data-pack-buy="${p.id}">Buy</button></div>`).join('')
      + `<p style="color:#d6ffe2;font-size:.88rem">Package minutes are used first on calls to that country, then your wallet balance.</p>`;
    body.querySelectorAll('[data-pack-buy]').forEach(b=>b.onclick=()=>buyPack(b.dataset.packBuy));
  }
  else if(subName==='addmoney'){
    title.textContent = 'Add money';
    body.innerHTML = `
      <div class="method-tabs">
        <button data-am-mode="manual" class="${addMoneyMode==='manual'?'selected':''}">➤ Manual (Send Money)</button>
        <button data-am-mode="instant" class="${addMoneyMode==='instant'?'selected':''}">⚡ Instant Auto Pay</button>
      </div>
      <div class="pill-row">${['Bangla QR','bKash','Nagad','Rocket'].map(m=>`<button class="pill ${addMoneyMethod===m?'selected':''}" data-am-method="${m}">${m==='Bangla QR'?'▦ Bangla QR':m==='bKash'?'বিকাশ':m==='Nagad'?'নগদ':'রকেট'}</button>`).join('')}</div>
      <div id="amContent"></div>`;
    body.querySelectorAll('[data-am-mode]').forEach(b=>b.onclick=()=>{ addMoneyMode=b.dataset.amMode; renderSub(); });
    body.querySelectorAll('[data-am-method]').forEach(b=>b.onclick=()=>{ addMoneyMethod=b.dataset.amMethod; renderSub(); });
    renderAddMoneyContent();
  }
  else if(subName==='cashout'){
    title.textContent = 'Cash Out';
    body.innerHTML = subCard(`
      <h4>👑 Cash Out · ক্যাশআউট</h4><p>সর্বনিম্ন ৳100। Demo: balance থেকে কেটে ক্যাশআউট অনুরোধ পাঠানো হবে।</p>
      <form id="cashoutForm">
        <label>Amount (৳)<input id="coAmount" type="number" min="100" placeholder="e.g. 500" required></label>
        <label>Method<select id="coMethod"><option>bKash</option><option>Nagad</option><option>Rocket</option></select></label>
        <label>Number<input id="coNumber" placeholder="01XXXXXXXXX" required></label>
        <label>Txn PIN<input id="coPin" type="password" inputmode="numeric" maxlength="4" placeholder="4-digit PIN" required></label>
        <button class="sub-btn" type="submit">Cash Out Request</button>
      </form>`)
      + subCard(`<p>💡 PIN সেট করা নেই? আগে <b>Txn PIN</b> মেনু থেকে ৪ ডিজিটের PIN সেট করুন।</p>`);
    $('#cashoutForm').onsubmit = e=>{
      e.preventDefault();
      const amt = parseFloat($('#coAmount').value);
      if(!S.txnPin){ toast('আগে Txn PIN সেট করুন 🔑'); openSub('txnpin'); return; }
      if($('#coPin').value !== S.txnPin){ toast('❌ ভুল Txn PIN — try again'); return; }
      if(!(amt>=100)){ toast('সর্বনিম্ন ক্যাশআউট ৳100'); return; }
      if(amt > S.balance){ toast('ব্যালেন্স কম — insufficient balance'); return; }
      S.balance -= amt;
      addTx(`Cash Out via ${$('#coMethod').value} (${$('#coNumber').value})`, -amt); save();
      renderBalance(); renderTx(); renderUser();
      toast(`✅ Cash Out request sent! <b>${fmt(amt)}</b> via ${$('#coMethod').value} (demo)`);
      closeSub();
    };
  }
  else if(subName==='txnpin'){
    title.textContent = 'Txn PIN';
    body.innerHTML = subCard(`
      <h4>🔑 Transaction PIN</h4><p>${S.txnPin?'PIN সেট করা আছে — বদলাতে পুরোনো PIN দিন।':'এখনো PIN সেট করেননি — ৪ ডিজিটের PIN সেট করুন (demo: 1234)।'}</p>
      <form id="pinForm">
        ${S.txnPin?'<label>Old PIN<input id="pinOld" type="password" inputmode="numeric" maxlength="4" required></label>':''}
        <label>New PIN<input id="pinNew" type="password" inputmode="numeric" maxlength="4" placeholder="4 digits" required></label>
        <label>Confirm PIN<input id="pinConfirm" type="password" inputmode="numeric" maxlength="4" required></label>
        <button class="sub-btn" type="submit">${S.txnPin?'Change PIN':'Set PIN'}</button>
      </form><p class="muted small" style="margin-top:.6rem">⚠️ Demo PIN is stored only in this browser. Production PINs are hashed on a server.</p>`);
    $('#pinForm').onsubmit = e=>{
      e.preventDefault();
      const nw = $('#pinNew').value, cf = $('#pinConfirm').value;
      if(S.txnPin && $('#pinOld').value !== S.txnPin){ toast('❌ পুরোনো PIN ভুল'); return; }
      if(!/^\d{4}$/.test(nw)){ toast('PIN হতে হবে ঠিক ৪ ডিজিট'); return; }
      if(nw !== cf){ toast('PIN মিলছে না — confirm again'); return; }
      S.txnPin = nw; save(); toast('✅ Txn PIN saved! এখন Cash Out করতে পারবেন।'); renderSub();
    };
  }
  else if(subName==='referral'){
    title.textContent = 'Refer & Earn';
    const code = 'CHATPAY-' + ((S.user?.phone||'0171234').replace(/\D/g,'').slice(-4) || '0171');
    const friends = [
      {name:'Rahim Uddin', status:'Joined · first recharge done', earned:10},
      {name:'Fatema Khatun', status:'Joined · first recharge done', earned:10},
      {name:'Nusrat Jahan', status:'Joined · first recharge done', earned:10},
    ];
    const totalEarned = friends.reduce((a,f)=>a+f.earned,0);
    const claimable = Math.max(0, totalEarned - (S.refClaimedAmt||0));
    const shareText = encodeURIComponent(`CHAT-Pay-এ অ্যাকাউন্ট খুলুন, ৳10 ফ্রি ব্যালেন্স পান! আমার কোড: ${code}`);
    body.innerHTML = subCard(`<h4>🎁 বন্ধুকে আমন্ত্রণ করুন — দুজনেই পাবেন!</h4><p>বন্ধু আপনার কোড দিয়ে অ্যাকাউন্ট খুললে <b>বন্ধু পাবে ৳10</b>, আর প্রথম রিচার্জে <b>আপনি পাবেন ৳10</b> পর্যন্ত বোনাস।</p>
      <label>Your referral code<input readonly value="${code}" id="refCode"></label>
      <button class="sub-btn" id="refCopy">📋 Copy Code</button>
      <div class="qr-actions">
        <a href="https://wa.me/?text=${shareText}" target="_blank" rel="noopener">💬 WhatsApp</a>
        <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(location.href)}" target="_blank" rel="noopener">f Facebook</a>
      </div>
      <button class="sub-btn yellow" id="refClaim" ${claimable<=0?'disabled':''}>${claimable>0?`🎁 Claim ${fmt(claimable)} Reward`:'✅ All rewards claimed'}</button>`)
      + subCard(`<h4>👥 Joined through you (${friends.length})</h4>
        ${friends.map(f=>`<p>✅ <b>${f.name}</b> — ${f.status}<br><span style="color:var(--dark);font-weight:700">You earned ${fmt(f.earned)}</span></p>`).join('')}
        <p style="margin-top:.6rem"><b>Total earned: ${fmt(totalEarned)}</b> · Claimed: ${fmt(S.refClaimedAmt||0)}</p>`);
    $('#refCopy').onclick = ()=>copyText(code, 'Referral code copied ✅');
    const claimBtn = $('#refClaim');
    if(claimBtn) claimBtn.onclick = ()=>{ if(claimable<=0) return; S.refClaimedAmt = totalEarned; S.referralClaimed = true; save(); credit(claimable, 'Referral bonus'); toast(`🎉 <b>${fmt(claimable)}</b> referral bonus added!`); renderSub(); };
  }
  else if(subName==='watchad'){
    title.textContent = 'Watch Ad & Earn';
    const ADS = [
      {emoji:'🛍️', name:'BD Fashion Store', text:'50% OFF Eid Collection!'},
      {emoji:'📱', name:'Mobile Bazar', text:'Zero-interest EMI on smartphones'},
      {emoji:'🍔', name:'FoodPanda BD', text:'৳50 OFF first order'},
      {emoji:'✈️', name:'TravelBay', text:'Dhaka → Jeddah flights from ৳28,000'},
      {emoji:'💄', name:'Glow Cosmetics', text:'Buy 1 Get 1 Free — today only!'},
    ];
    const ad = ADS[Math.min(S.adsWatched||0, ADS.length-1)];
    const limit = 5, left = Math.max(0, limit-(S.adsWatched||0));
    body.innerHTML = subCard(`
      <p style="text-align:center"><b>আজ দেখেছেন ${S.adsWatched||0}/${limit}</b> · বাকি <b>${left}</b> · প্রতিটি Ad-এ <b>৳2</b></p>
      <div class="ad-box"><div><div style="font-size:2.4rem">${ad.emoji}</div><b>${ad.name}</b><div>${ad.text}</div><div id="adCount" class="small">${left>0?'Reward in 5s…':'আজকের লিমিট শেষ'}</div></div></div>
      <div class="ad-progress"><div id="adBar"></div></div>
      <button class="sub-btn yellow" id="adClaim" ${left>0?'disabled':''}>🎁 Claim ৳2 Reward</button>
      <p class="muted small" style="text-align:center;margin-top:.5rem">Demo ads — production-এ আসল AdMob/network বিজ্ঞাপন দেখাবে, advertiser রিওয়ার্ড দেয়।</p>`);
    if(left > 0){
      let p = 0;
      adTimer = setInterval(()=>{
        p += 10;
        const bar = $('#adBar'), cnt = $('#adCount');
        if(bar) bar.style.width = p + '%';
        if(cnt) cnt.textContent = p >= 100 ? '✅ Reward ready! Claim করুন' : `Reward in ${Math.ceil((100-p)/20)}s…`;
        if(p >= 100){ stopAd(); const b = $('#adClaim'); if(b) b.disabled = false; }
      }, 500);
    }
    const claimBtn = $('#adClaim');
    if(claimBtn) claimBtn.onclick = ()=>{
      if((S.adsWatched||0) >= limit){ toast('আজকের Ad লিমিট শেষ — আগামীকাল আবার চেষ্টা করুন'); return; }
      S.adsWatched = (S.adsWatched||0) + 1; save();
      credit(2, 'Watch Ad reward');
      toast(`🎁 <b>৳2</b> ad reward added! (${S.adsWatched}/${limit} today)`);
      renderSub();
    };
  }
  else if(subName==='profile'){
    title.textContent = 'My Profile';
    if(S.user){
      const avatarHtml = S.user.photo
        ? `<img class="profile-photo-preview" src="${S.user.photo}" alt="Profile photo">`
        : `<div class="avatar" style="margin:auto;background:#e8fff1;width:84px;height:84px;font-size:1.7rem">${S.user.name.slice(0,2).toUpperCase()}</div>`;
      body.innerHTML = subCard(`<div style="text-align:center">${avatarHtml}
        <h4 style="margin-top:.5rem">${S.user.name}</h4><p>${S.user.phone} · Balance ${fmt(S.balance)}</p>
        <p class="muted small">Member · CHAT-Pay user</p></div>
        <form id="profileForm"><label>Display name · নাম<input id="pfName" value="${S.user.name.replace(/"/g,'&quot;')}" required></label>
        <button class="sub-btn" type="submit">Save name</button></form>`)
        + subCard(`<h4>📷 ছবি বদলান</h4><p>আপনার প্রোফাইল ছবি আপলোড করুন (ছোট করে সেভ হয়, শুধু এই ব্রাউজারে)।</p>
        <label>Choose photo<input type="file" id="pfPhoto" accept="image/*"></label>
        ${S.user.photo?'<button class="sub-btn yellow" id="pfPhotoRemove">Remove photo</button>':''}`)
        + subCard(`<h4>📱 নম্বর বদলান</h4><p>Demo OTP: "Send OTP" চাপলে কোড এই পেজেই দেখানো হবে।</p>
        <label>New mobile number<input id="pfNewPhone" placeholder="01XXXXXXXXX" inputmode="tel"></label>
        <button class="sub-btn" id="pfSendOtp" type="button">Send OTP</button>
        <div id="pfOtpBox" class="hidden">
          <label>OTP code<input id="pfOtp" inputmode="numeric" placeholder="4-digit code"></label>
          <button class="sub-btn yellow" id="pfVerifyPhone" type="button">Verify &amp; Change Number</button>
        </div>`)
        + `<button class="sub-btn" id="pfLogout" style="background:#e53935">Log out · লগআউট</button>`;
      $('#profileForm').onsubmit = e=>{ e.preventDefault(); S.user.name = $('#pfName').value.trim() || S.user.name; save(); renderUser(); toast('✅ Profile updated!'); renderSub(); };
      $('#pfPhoto').onchange = e=>{
        const file = e.target.files[0]; if(!file) return;
        const reader = new FileReader();
        reader.onload = ()=>{
          const img = new Image();
          img.onload = ()=>{
            const cv = document.createElement('canvas'); cv.width = cv.height = 160;
            const ctx = cv.getContext('2d');
            const side = Math.min(img.width, img.height);
            ctx.drawImage(img, (img.width-side)/2, (img.height-side)/2, side, side, 0, 0, 160, 160);
            S.user.photo = cv.toDataURL('image/jpeg', .82); save(); renderUser();
            toast('📷 Profile photo updated!'); renderSub();
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      };
      const rmBtn = $('#pfPhotoRemove');
      if(rmBtn) rmBtn.onclick = ()=>{ S.user.photo = null; save(); renderUser(); renderSub(); toast('Photo removed'); };
      let demoOtp = null;
      $('#pfSendOtp').onclick = ()=>{
        const np = $('#pfNewPhone').value.trim();
        if(!/^01\d{9}$/.test(np.replace(/\s/g,''))){ toast('সঠিক 11-digit নম্বর দিন (01XXXXXXXXX)'); return; }
        demoOtp = String(Math.floor(1000 + Math.random()*9000));
        $('#pfOtpBox').classList.remove('hidden');
        toast(`📩 Demo OTP: <b>${demoOtp}</b>`);
      };
      $('#pfVerifyPhone').onclick = ()=>{
        if(!demoOtp || $('#pfOtp').value.trim() !== demoOtp){ toast('❌ ভুল OTP'); return; }
        S.user.phone = $('#pfNewPhone').value.trim(); save(); renderUser();
        toast('✅ Mobile number updated!'); renderSub();
      };
      $('#pfLogout').onclick = ()=>{ S.user = null; save(); renderUser(); closeSub(); toast('Logged out. আবার Sign in করুন!'); };
    } else {
      body.innerHTML = subCard(`<h4>👤 আপনি এখনো সাইন ইন করেননি</h4><p>সাইন ইন করলে ৳10 ওয়েলকাম ব্যালেন্স ও আপনার ওয়ালেট সেভ থাকবে।</p><button class="sub-btn" id="pfSignin">Sign in / Register</button>`);
      $('#pfSignin').onclick = ()=>{ closeSub(); setAuthMode('register'); $('#authOverlay').classList.remove('hidden'); };
    }
  }
  else if(subName==='agentdash'){
    title.textContent = 'Agent Dashboard';
    const A = S.agent;
    if(!A.joined){
      body.innerHTML = subCard(`<h4>🧑‍💼 এজেন্ট হতে আবেদন করুন</h4>
        <p>কোনো ইনভেস্ট/জামানত লাগবে না। আবেদন করলেই ড্যাশবোর্ডে কাস্টমার, কমিশন ও সাব-এজেন্ট প্যানেল পাবেন (demo data সহ)।</p>
        <form id="dashJoinForm">
          <label>আপনার নাম<input id="djName" required placeholder="Full name" value="${(S.user?.name||'').replace(/"/g,'&quot;')}"></label>
          <label>মোবাইল নম্বর<input id="djPhone" required placeholder="01XXXXXXXXX" inputmode="tel" value="${(S.user?.phone||'').replace(/"/g,'&quot;')}"></label>
          <label>এলাকা / দেশ<input id="djArea" required placeholder="e.g. Jeddah, Saudi Arabia"></label>
          <button class="sub-btn" type="submit">🚀 Agent হিসেবে যোগ দিন (Free)</button>
        </form>`)
        + subCard(`<h4>💰 কমিশন হার</h4><p>A) নিজের কাস্টমারকে রিচার্জ — <b>15%</b><br>C) কাস্টমার নিজে বিকাশ/নগদে রিচার্জ — <b>10%</b><br>B) অন্য এজেন্ট রিচার্জ দিলে মালিক হিসেবে — <b>5%</b><br>D) সাব-এজেন্টের রিচার্জে আজীবন — <b>3%</b></p>`);
      $('#dashJoinForm').onsubmit = e=>{
        e.preventDefault();
        joinAgent($('#djName').value.trim(), $('#djPhone').value.trim(), $('#djArea').value.trim());
        toast(`🎉 স্বাগতম <b>${S.agent.name}</b>! আপনার Agent Code: <b>${S.agent.code}</b>`);
        renderSub();
      };
    } else {
      const T = agentTotals();
      const withdrawn = Math.max(0, T.total - A.businessBalance);
      body.innerHTML = `
        ${subCard(`<div style="display:flex;align-items:center;gap:.6rem;flex-wrap:wrap"><div class="avatar" style="background:#e8fff1">${A.name.slice(0,2).toUpperCase()}</div>
          <div style="flex:1;min-width:140px"><b>${A.name}</b><small style="display:block;color:var(--muted)">${A.area} · Agent ✅</small></div>
          <button class="agent-code" id="agentCopyCode" title="Copy code">${A.code} ⧉</button></div>`)}
        <div class="dash-stats">
          <div class="dash-stat highlight"><b>${fmt(T.today)}</b><small>Today's commission · আজকের</small></div>
          <div class="dash-stat"><b>${fmt(T.total)}</b><small>Total commission · মোট আয়</small></div>
          <div class="dash-stat"><b>${fmt(A.businessBalance)}</b><small>Business wallet · Cash Out-এর জন্য</small></div>
          <div class="dash-stat"><b>${A.customers.length} 👥 · ${A.subs.length} 🧑‍💼</b><small>Customers · Sub-agents</small></div>
        </div>
        ${subCard(`<h4>💳 Business Wallet Cash Out</h4><p>সর্বনিম্ন ৳100 হলেই বিকাশ/নগদ/রকেটে ক্যাশআউট। Available: <b>${fmt(A.businessBalance)}</b> · Already withdrawn: ${fmt(withdrawn)}</p>
          <form id="agentCashoutForm">
            <label>Amount (৳)<input id="acAmount" type="number" min="100" placeholder="e.g. ${Math.max(100,Math.floor(A.businessBalance))}" required></label>
            <label>Method<select id="acMethod"><option>bKash</option><option>Nagad</option><option>Rocket</option></select></label>
            <label>Number<input id="acNumber" placeholder="01XXXXXXXXX" required></label>
            <label>Txn PIN<input id="acPin" type="password" inputmode="numeric" maxlength="4" placeholder="4-digit PIN" required></label>
            <button class="sub-btn" type="submit">💸 Cash Out Request</button>
          </form>
          ${A.cashouts.length?`<ul style="list-style:none;margin-top:.7rem">${A.cashouts.map(c=>`<li class="cashout-history" style="display:flex;justify-content:space-between;border-top:1px solid #e2f2e8;padding:.5rem 0;font-size:.88rem"><span>${c.method} · ${c.number}<small style="display:block;color:var(--muted)">${c.when} · ${c.status}</small></span><b>−${fmt(c.amt)}</b></li>`).join('')}</ul>`:''}
          <p class="muted small" style="margin-top:.5rem">PIN না সেট করা থাকলে More → Txn PIN থেকে সেট করুন (demo: 1234)।</p>`)}
        ${subCard(`<h4>🕐 Recent commissions · সাম্প্রতিক কমিশন</h4>
          ${A.ledger.map(l=>`<div style="display:flex;justify-content:space-between;gap:.5rem;border-top:1px solid #e2f2e8;padding:.5rem 0;font-size:.9rem"><span>${l.label}<small style="display:block;color:var(--muted)">${l.when}</small></span><b style="color:var(--dark)">+${fmt(l.amt)}</b></div>`).join('')}`)}
        <h4 style="color:#fff;margin:.4rem 0 .5rem">👥 My Customers (${A.customers.length}) · তোমার কাস্টমার</h4>
        <div id="agentCustomers">
          ${A.customers.map((c,i)=>`<div class="agent-item"><div class="avatar" style="background:#e8fff1;width:46px;height:46px;font-size:.95rem">${c.name.slice(0,2).toUpperCase()}</div>
            <span class="grow"><b>${c.name}</b><small>${c.phone} · ${c.area}</small><small>Joined ${c.joined} · Last recharge: ${c.last} · Total recharge ${fmt(c.recharge)}</small></span>
            <span style="text-align:right"><span class="earn">+${fmt(c.earned)}</span><small style="display:block;color:var(--muted)">earned</small>
            <button class="call-mini-btn" style="margin-top:.3rem;margin-left:auto" data-agent-call="${c.phone}" title="Call customer">📞</button></span></div>`).join('')}
        </div>
        ${subCard(`<h4>➕ নতুন কাস্টমার যোগ করুন</h4>
          <form id="addCustomerForm" class="sub-form">
            <input id="ncName" required placeholder="Customer name">
            <input id="ncPhone" required placeholder="Mobile number (01... / +966...)">
            <input id="ncArea" placeholder="Area / Country (e.g. Jeddah)">
            <button type="submit">👥 Add Customer</button>
          </form>`)}
        <h4 style="color:#fff;margin:.4rem 0 .5rem">🧑‍💼 Sub-Agents / Resellers (${A.subs.length}) · সাব-এজেন্ট</h4>
        <div id="agentSubs">
          ${A.subs.map(s=>`<div class="agent-item"><div class="avatar" style="background:#fff3d6;width:46px;height:46px;font-size:.95rem;color:#7a5b00">${s.name.slice(0,2).toUpperCase()}</div>
            <span class="grow"><b>${s.name}</b><small>${s.area} · Code ${s.code}</small><small>Joined ${s.joined} · ${s.customers} customers · Recharge ${fmt(s.recharge)}</small></span>
            <span style="text-align:right"><span class="earn">+${fmt(s.youEarned)}</span><small style="display:block;color:var(--muted)">you earned (3%)</small><small style="color:var(--dark);font-weight:700">${s.status}</small></span></div>`).join('')}
        </div>
        ${subCard(`<h4>➕ নতুন সাব-এজেন্ট (Reseller) যোগ করুন</h4><p>তার যোগ্য রিচার্জে আপনি আজীবন <b>3%</b> পাবেন।</p>
          <form id="addSubForm" class="sub-form">
            <input id="nsName" required placeholder="Sub-agent shop/name">
            <input id="nsPhone" required placeholder="Mobile number">
            <input id="nsArea" placeholder="Area / Country">
            <button type="submit">🧑‍💼 Add Sub-Agent</button>
          </form>`)}`;
      const cc = $('#agentCopyCode');
      if(cc) cc.onclick = ()=>copyText(A.code, 'Agent code copied ✅');
      body.querySelectorAll('[data-agent-call]').forEach(b=>b.onclick=()=>callNumberRaw(b.dataset.agentCall));
      $('#addCustomerForm').onsubmit = e=>{
        e.preventDefault();
        A.customers.unshift({name:$('#ncName').value.trim(), phone:$('#ncPhone').value.trim(), area:$('#ncArea').value.trim()||'—', joined:'Just now', recharge:0, earned:0, last:'—'});
        save(); toast(`👥 <b>${A.customers[0].name}</b> কাস্টমার হিসেবে যোগ হয়েছে!`); renderSub();
      };
      $('#addSubForm').onsubmit = e=>{
        e.preventDefault();
        const nm = $('#nsName').value.trim(), ph = $('#nsPhone').value.trim();
        const code = 'CPSUB-' + (ph.replace(/\D/g,'').slice(-4) || Math.floor(1000+Math.random()*9000));
        A.subs.unshift({name:nm, phone:ph, area:$('#nsArea').value.trim()||'—', code, joined:'Just now', recharge:0, youEarned:0, customers:0, status:'Active'});
        save(); toast(`🧑‍💼 Sub-agent <b>${nm}</b> added · Code ${code}`); renderSub();
      };
      $('#agentCashoutForm').onsubmit = e=>{
        e.preventDefault();
        const amt = parseFloat($('#acAmount').value), method = $('#acMethod').value, num = $('#acNumber').value.trim();
        if(!S.txnPin){ toast('🔑 আগে Txn PIN সেট করুন — More → Txn PIN (demo: 1234)'); openSub('txnpin'); return; }
        if($('#acPin').value !== S.txnPin){ toast('❌ ভুল Txn PIN'); return; }
        if(!(amt>=100)){ toast('সর্বনিম্ন Cash Out ৳100'); return; }
        if(amt > A.businessBalance){ toast(`Business wallet-এ ${fmt(A.businessBalance)} আছে — এর বেশি Cash Out করা যাবে না`); return; }
        A.businessBalance = +(A.businessBalance - amt).toFixed(2);
        A.cashouts.unshift({amt, method, number:num, when:'Just now', status:'Processing ⏳'});
        save();
        toast(`💸 Cash Out request sent! <b>${fmt(amt)}</b> via ${method} · Business balance ${fmt(A.businessBalance)}`);
        renderSub();
      };
    }
  }
  else if(subName==='notifications'){
    title.textContent = 'Notifications';
    S.notifSeen = true; save(); renderBell();
    body.innerHTML = `
      <div class="notif-item"><span>🎁</span><div><b>Welcome bonus!</b><p style="color:#d6ffe2;font-size:.9rem">আপনার অ্যাকাউন্টে ৳10 ওয়েলকাম ব্যালেন্স যোগ হয়েছে।</p></div></div>
      <div class="notif-item"><span>📦</span><div><b>Weekend offer</b><p style="color:#d6ffe2;font-size:.9rem">Bangladesh 100 min pack মাত্র ৳110 — Packages মেনু থেকে কিনুন!</p></div></div>`;
  }
  else if(subName==='faq'){
    title.textContent = 'FAQ & Help';
    const faqs = [
      ['কল রেট কত?', 'বাংলাদেশে ৳1.30/min থেকে। নম্বর টাইপ করলেই স্ক্রিনে রেট ও কত মিনিট কথা বলা যাবে দেখা যায়।'],
      ['টাকা কীভাবে যোগ করব?', 'Wallet বা More → bKash/Nagad থেকে Bangla QR স্ক্যান করুন, অথবা Manual Send Money করে TrxID দিন।'],
      ['ব্যালেন্স কি মেয়াদোত্তীর্ণ হয়?', 'না — কোনো মেয়াদ নেই। একবার যোগ করলে যতদিন ইচ্ছা কল করতে পারবেন।'],
      ['Cash Out কীভাবে করব?', 'More → Cash Out-এ গিয়ে পরিমাণ, বিকাশ/নগদ নম্বর ও Txn PIN দিন (সর্বনিম্ন ৳100)।'],
      ['সাহায্য দরকার?', 'Dialer থেকে 121-এ ফ্রি কল করুন — কোনো লগইন লাগবে না। বাংলা ও English দুটোতেই সাপোর্ট।'],
    ];
    body.innerHTML = faqs.map(([q,a])=>`<details class="faq-item"><summary>${q}</summary><p>${a}</p></details>`).join('')
      + `<button class="sub-btn yellow" id="faqCall">🎧 Free 121 Customer Care Call</button>`;
    $('#faqCall').onclick = ()=>{ closeSub(); dialled = '121'; countrySelect.value = '+880'; renderDial(); openTab('dialer'); startCall('121'); };
  }
  renderBalance();
}

function renderAddMoneyContent(){
  const box = $('#amContent'); if(!box) return;
  if(addMoneyMode === 'instant'){
    box.innerHTML = subCard(`
      <h4>⚡ Instant Auto Pay — ${addMoneyMethod}</h4><p>সাথে সাথে ব্যালেন্স যোগ হবে (demo payment, আসল টাকা কাটবে না)।</p>
      <div class="pill-row">${[100,200,500,1000].map(a=>`<button class="pill ${instantAmt===a?'selected':''}" data-inst-amt="${a}" style="color:${instantAmt===a?'var(--dark)':''};background:${instantAmt===a?'#fff':'#e8fff1'};border-color:#bfeccd">${fmt(a)}</button>`).join('')}</div>
      <button class="sub-btn" id="instantPayBtn">Pay ${fmt(instantAmt)} via ${addMoneyMethod}</button>`);
    box.querySelectorAll('[data-inst-amt]').forEach(b=>b.onclick=()=>{ instantAmt = +b.dataset.instAmt; renderAddMoneyContent(); });
    $('#instantPayBtn').onclick = ()=>{ credit(instantAmt, `Instant recharge via ${addMoneyMethod}`); toast(`✅ ${fmt(instantAmt)} added via ${addMoneyMethod} · Balance <b>${fmt(S.balance)}</b>`); renderAddMoneyContent(); };
    return;
  }
  if(addMoneyMethod === 'Bangla QR'){
    box.innerHTML = `<div class="qr-card">
      <div class="qr-head"><b>Pay with Bangla QR</b><small>বিকাশ · নগদ · রকেট · যেকোনো ব্যাংক অ্যাপ</small></div>
      <img class="qr-img" src="assets/demo-qr.png" alt="Demo Bangla QR code">
      <div style="font-weight:800;margin-top:.6rem">CHAT-Pay (Demo Merchant)</div>
      <p class="muted small">স্ক্যান করে এই ডেমো QR-এ টাকা পাঠালে আসল কোনো লেনদেন হবে না — QR-এ লেখা আছে "DEMO"।</p>
      <div class="qr-actions">
        <a href="assets/demo-qr.png" download="chatpay-demo-qr.png">⬇ ডাউনলোড</a>
        <button id="qrShareBtn">🔗 শেয়ার</button>
      </div></div>
      <p style="color:#d6ffe2;font-size:.88rem;text-align:center;margin-top:.7rem">টাকা পাঠানোর পর নিচের Manual ফর্মে TrxID দিন, অথবা Instant Auto Pay দিয়ে সাথে সাথে যোগ করুন।</p>`;
    $('#qrShareBtn').onclick = async ()=>{
      const data = {title:'CHAT-Pay', text:'CHAT-Pay demo payment QR', url: location.href};
      try{ if(navigator.share) await navigator.share(data); else throw 0; }
      catch(e){ copyText(location.href, 'Payment link copied ✅'); }
    };
    return;
  }
  box.innerHTML = subCard(`
    <h4>${addMoneyMethod} Send Money (Manual)</h4>
    <p>১) নিচের নম্বরে Send Money করুন: <b>${MANUAL_NUMBERS[addMoneyMethod]||''}</b></p>
    <form id="manualForm">
      <label>Amount sent (৳)<input id="maAmount" type="number" min="10" placeholder="e.g. 500" required></label>
      <label>Transaction ID (TrxID)<input id="maTrx" placeholder="e.g. 9HX7K2PQR1" required></label>
      <button class="sub-btn" type="submit">✅ আমি টাকা পাঠিয়েছি — Verify</button>
    </form><p class="muted small" style="margin-top:.5rem">Demo: যেকোনো TrxID (কমপক্ষে ৬ অক্ষর) দিলেই ব্যালেন্স যোগ হবে। Production-এ সার্ভার bKash/Nagad API দিয়ে যাচাই করবে।</p>`);
  $('#manualForm').onsubmit = e=>{
    e.preventDefault();
    const amt = parseFloat($('#maAmount').value), trx = $('#maTrx').value.trim();
    if(!(amt>=10)){ toast('সর্বনিম্ন ৳10'); return; }
    if(trx.length < 6){ toast('সঠিক TrxID দিন (কমপক্ষে ৬ অক্ষর)'); return; }
    credit(amt, `${addMoneyMethod} manual recharge (${trx})`);
    toast(`✅ ${fmt(amt)} added · Balance <b>${fmt(S.balance)}</b>`);
    closeSub(); openTab('wallet');
  };
}

function buyPack(id){
  const p = PACKAGES.find(x=>x.id===id); if(!p) return;
  if(S.packMins > 0 && S.packCode !== p.code){ toast(`আগে আপনার ${S.packLabel} প্যাক শেষ করুন (${Math.floor(S.packMins)} min বাকি)`); return; }
  if(S.balance < p.price){ toast(`ব্যালেন্স কম — ${fmt(p.price)} লাগবে। আগে Add Money করুন।`); openSub('addmoney'); return; }
  S.balance -= p.price; S.packMins += p.mins; S.packCode = p.code; S.packLabel = p.name;
  addTx(`Package: ${p.name}`, -p.price); save();
  renderBalance(); renderTx(); renderUser();
  toast(`📦 <b>${p.name}</b> activated! ${p.mins} minutes`);
  renderSub();
}

/* ---------- favorites ---------- */
function favorites(){ return S.contacts.filter(c=>c.fav); }
function renderFavorites(){
  const chips = $('#favChips'), list = $('#favContacts');
  const favs = favorites();
  if(chips) chips.innerHTML = favs.length
    ? favs.map(c=>`<button class="fav-chip" data-fav-call="${c.number}">⭐ ${c.name}</button>`).join('')
    : '<span class="empty">No favorites yet — tap ☆ Add current number</span>';
  if(list) list.innerHTML = favs.length
    ? `<ul class="contacts-list">${favs.map(c=>`<li><div class="avatar">${c.name.replace(/[()]/g,'').trim().slice(0,2).toUpperCase()}</div><span class="grow"><b>${c.name}</b><small>${c.number}</small></span><button class="call-mini-btn" data-fav-call="${c.number}">📞</button></li>`).join('')}</ul>`
    : '<p style="color:#d6ffe2;font-size:.88rem;margin-bottom:.5rem">স্টার ☆ চাপ দিয়ে কন্ট্যাক্ট favorite করুন</p>';
}
document.addEventListener('click', e=>{
  const b = e.target.closest('[data-fav-call]'); if(!b) return;
  callNumberRaw(b.dataset.favCall);
});
$('#favAddCurrent')?.addEventListener('click', ()=>{
  const num = (dialled||'').trim();
  if(!num){ toast('⭐ আগে Dialer-এ একটি নম্বর টাইপ করুন'); return; }
  let c = S.contacts.find(x=>x.number.replace(/\D/g,'') === num.replace(/\D/g,''));
  if(!c){ c = {name:'Saved ' + num.slice(-4), number:num, fav:true}; S.contacts.push(c); }
  c.fav = true; save(); renderFavorites(); renderContacts();
  toast(`⭐ <b>${c.name}</b> added to Favorites — one tap to call!`);
});

/* ---------- promo codes ---------- */
const PROMOS = { WELCOME10:10, BANGLA20:20, SAUDI50:50, CHATPAY100:100 };
$('#promoApply')?.addEventListener('click', applyPromo);
$('#promoInput')?.addEventListener('keydown', e=>{ if(e.key==='Enter'){ e.preventDefault(); applyPromo(); }});
function applyPromo(){
  const code = ($('#promoInput').value||'').trim().toUpperCase();
  if(!code) return;
  if(!(code in PROMOS)){ toast('❌ Invalid promo code — try WELCOME10'); return; }
  if(S.usedPromos.includes(code)){ toast(`🎟️ Code <b>${code}</b> already used`); return; }
  S.usedPromos.push(code); save();
  credit(PROMOS[code], `Promo code ${code}`);
  $('#promoInput').value = '';
  toast(`🎉 Promo applied! <b>${fmt(PROMOS[code])}</b> bonus added.`);
}

/* calls tab */
function contactNameFor(number){
  const d = String(number||'').replace(/\D/g,'');
  const c = S.contacts.find(x=>{ const xd = x.number.replace(/\D/g,''); return xd && (d.endsWith(xd.slice(-10)) || xd.endsWith(d.slice(-10))); });
  return c ? c.name : null;
}
function renderCalls(q=''){
  const ul = $('#callsList'); if(!ul) return;
  $('#callsBadge').textContent = S.calls.length ? S.calls.length + ' calls' : 'History';
  const sum = $('#callsSummary');
  if(sum){
    const totalMin = S.calls.reduce((a,c)=>{ const [m,s] = c.dur.split(':').map(Number); return a + (m||0) + (s||0)/60; },0);
    const totalCost = S.calls.reduce((a,c)=>a+(c.cost||0),0);
    sum.innerHTML = `<div><b>${S.calls.length}</b><small>Calls · মোট কল</small></div><div><b>${totalMin.toFixed(1)} min</b><small>Talk time · কথা</small></div><div><b>${fmt(totalCost)}</b><small>Spent · খরচ</small></div>`;
  }
  const rows = S.calls.map((c,i)=>({...c, idx:i, name:contactNameFor(c.raw||c.number)}))
    .filter(c=>!q || (c.number+' '+(c.name||'')).toLowerCase().includes(q.toLowerCase()));
  ul.innerHTML = rows.length ? rows.map(c=>`
    <li><div class="avatar" style="width:46px;height:46px;font-size:1.15rem">📞</div>
    <span class="grow"><b>${c.name ? c.name + ' · ' : ''}${c.number}</b><small>🕐 ${c.t||''} · ⏱ ${c.dur} · ${c.cost>0?'−'+fmt(c.cost):'📦 Pack / Free'}</small></span>
    <button class="call-mini-btn" data-redial="${c.idx}" title="Call again">📞</button></li>`).join('')
    : `<li><span class="grow">${S.calls.length?'No calls match your search':'No calls yet'}<small>Dialer থেকে আপনার প্রথম কল করুন!</small></span></li>`;
}
$('#callSearch')?.addEventListener('input', e=>renderCalls(e.target.value));
$('#callsList')?.addEventListener('click', e=>{
  const b = e.target.closest('[data-redial]'); if(!b) return;
  const c = S.calls[+b.dataset.redial]; if(!c) return;
  callNumberRaw(c.raw || c.number);
});
function callNumberRaw(raw){
  let num = String(raw).replace(/[^\d+]/g,'');
  if(num.startsWith('+880')){ countrySelect.value = '+880'; dialled = num; }
  else if(num.startsWith('880')){ countrySelect.value = '+880'; dialled = '+' + num; }
  else if(num.startsWith('+')){ const c = COUNTRIES.find(x=>num.startsWith(x.code)); if(c) countrySelect.value = c.code; dialled = num; }
  else if(num === '121'){ countrySelect.value = '+880'; dialled = '121'; }
  else { countrySelect.value = '+880'; dialled = num; }
  S.country = countrySelect.value; save();
  renderDial(); openTab('dialer'); startCall(dialled);
}

/* contacts tab */
function renderContacts(q=''){
  const ul = $('#contactsList'); if(!ul) return;
  const list = S.contacts.map((c,i)=>({...c, idx:i})).filter(c=>(c.name+c.number).toLowerCase().includes(q.toLowerCase()));
  $('#contactsCount').textContent = S.contacts.length + ' saved';
  ul.innerHTML = list.map(c=>`
    <li><div class="avatar">${c.name.replace(/[()]/g,'').trim().slice(0,2).toUpperCase()}</div>
    <span class="grow"><b>${c.name}</b><small>${c.number}</small></span>
    <button class="star-btn ${c.fav?'on':''}" data-contact-fav="${c.idx}" title="Favorite">${c.fav?'⭐':'☆'}</button>
    <button class="msg-mini-btn" data-contact-msg="${c.idx}" title="Chat">💬</button>
    <button class="call-mini-btn" data-contact-call="${c.idx}" title="Call">📞</button>
    <button class="del-btn" data-contact-del="${c.idx}" title="Delete">🗑</button></li>`).join('')
    || '<li><span class="grow">No contacts found</span></li>';
}
$('#contactSearch')?.addEventListener('input', e=>renderContacts(e.target.value));
$('#contactsList')?.addEventListener('click', e=>{
  const favB = e.target.closest('[data-contact-fav]'), delB = e.target.closest('[data-contact-del]');
  if(favB){ const c = S.contacts[+favB.dataset.contactFav]; if(c){ c.fav = !c.fav; save(); renderContacts($('#contactSearch')?.value||''); renderFavorites(); toast(c.fav?`⭐ <b>${c.name}</b> Favorites-এ যোগ হয়েছে`:`☆ <b>${c.name}</b> Favorites থেকে সরানো হয়েছে`); } return; }
  if(delB){ const c = S.contacts[+delB.dataset.contactDel]; if(c){ S.contacts.splice(+delB.dataset.contactDel,1); save(); renderContacts(); renderFavorites(); toast(`🗑 <b>${c.name}</b> contact deleted`); } return; }
  const callB = e.target.closest('[data-contact-call]'), msgB = e.target.closest('[data-contact-msg]');
  if(callB){ const c = S.contacts[+callB.dataset.contactCall]; if(c) callNumberRaw(c.number); }
  if(msgB){
    const c = S.contacts[+msgB.dataset.contactMsg]; if(!c) return;
    if(c.chatId){ openTab('chats'); openThread(c.chatId); return; }
    const id = 'c' + Date.now();
    c.chatId = id;
    S.chats.unshift({id, name:c.name, initials:c.name.trim().slice(0,2).toUpperCase(), status:'● CHAT-Pay contact', unread:0,
      msgs:[{from:'them', text:`Assalamu alaikum! আমি ${c.name}। CHAT-Pay-এ যোগ হয়েছি — মেসেজ করুন!`, t:nowTime()}]});
    save(); openTab('chats'); openThread(id);
  }
});
$('#addContactForm')?.addEventListener('submit', e=>{
  e.preventDefault();
  const name = $('#newContactName').value.trim(), number = $('#newContactNumber').value.trim();
  if(!name || !number) return;
  S.contacts.push({name, number}); save();
  e.target.reset(); renderContacts();
  toast(`👥 <b>${name}</b> saved to contacts`);
});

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
const FX = { BDT:{sym:'৳', rate:1, label:'BDT'}, SAR:{sym:'SAR ', rate:32, label:'SAR'}, AED:{sym:'AED ', rate:33, label:'AED'}, USD:{sym:'$', rate:120, label:'USD'} };
function fmtRate(bdt){
  const cur = FX[S.currency] || FX.BDT;
  return cur.sym + (bdt/cur.rate).toFixed(2);
}
function syncCurrencyPills(){
  $$('[data-currency]').forEach(b=>b.classList.toggle('active', b.dataset.currency===S.currency));
  const note = $('#fxNote');
  if(note) note.textContent = S.currency==='BDT' ? 'Rates shown in Bangladeshi Taka (৳). Balance is always kept in BDT.' : `Rates converted: 1 ${S.currency} ≈ ${FX[S.currency].rate} ৳ · Wallet balance stays in BDT.`;
}
document.addEventListener('click', e=>{
  const b = e.target.closest('[data-currency]'); if(!b) return;
  S.currency = b.dataset.currency; save(); syncCurrencyPills();
  renderRates($('#rateSearchPage')?.value||'');
  toast(`💱 Rates now shown in <b>${b.dataset.currency}</b>`);
});
function rateRow(c, forPhone){
  const mins = Math.floor(500/c.rate);
  if(forPhone) return `<li><span class="flag">${c.flag}</span><span class="grow"><b>${c.name}</b><small>${c.code} · ৳500 = ${mins} min</small></span><b>${fmtRate(c.rate)}<small style="display:block;font-weight:600">/min (${S.currency})</small></b><button class="rcall" data-code="${c.code}">Call</button></li>`;
  return `<tr><td>${c.flag} <b>${c.name}</b></td><td>${c.code}</td><td><span class="rate-pill">${fmtRate(c.rate)}/min</span></td><td>${mins} minutes</td><td><button class="btn btn-green" data-code="${c.code}">📞 Call</button></td></tr>`;
}
function renderRates(q=''){
  const list = COUNTRIES.filter(c=>(c.name+c.code).toLowerCase().includes(q.toLowerCase()));
  $('#rateListPhone').innerHTML = list.map(c=>rateRow(c,true)).join('') || '<li>No country found</li>';
  $('#rateTableBody').innerHTML = list.map(c=>rateRow(c,false)).join('');
  syncCurrencyPills();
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
  $('#threadMsgs').innerHTML = activeChat.msgs.map((m,i)=>{
    const body = m.voice
      ? `<span class="voice-bubble"><button type="button" class="voice-play" data-voice-play="${i}" data-secs="${m.voice}">▶</button><span class="voice-bar"><div></div></span><span class="voice-dur">0:${String(m.voice).padStart(2,'0')}</span></span>`
      : m.text;
    const ticks = m.from==='me' ? '<span class="ticks" title="Seen">✓✓</span>' : '';
    return `<div class="msg ${m.from}">${body}<small>${m.t}${ticks}</small></div>`;
  }).join('');
  const box = $('#threadMsgs'); box.scrollTop = box.scrollHeight;
}
/* voice message playback (demo player) */
$('#threadMsgs')?.addEventListener('click', e=>{
  const b = e.target.closest('[data-voice-play]'); if(!b) return;
  const bar = b.parentElement.querySelector('.voice-bar div');
  const secs = +b.dataset.secs || 5;
  if(b.textContent === '⏸'){ b.textContent = '▶'; if(bar){ bar.style.transition='none'; bar.style.transform='scaleX(0)'; } return; }
  b.textContent = '⏸';
  if(bar){ bar.style.transition = `transform ${secs}s linear`; requestAnimationFrame(()=>{ bar.style.transform = 'scaleX(1)'; }); }
  setTimeout(()=>{ if(b.isConnected){ b.textContent = '▶'; if(bar){ bar.style.transition='none'; bar.style.transform='scaleX(0)'; } } }, secs*1000);
});
/* emoji picker */
const EMOJIS = ['😊','😂','❤️','👍','🙏','😍','🎉','🤲','💯','🔥','👏','😢','😮','🌹','☕','📞'];
const emojiRow = $('#emojiRow');
if(emojiRow) emojiRow.innerHTML = EMOJIS.map(e=>`<button type="button" data-emoji="${e}">${e}</button>`).join('');
$('#emojiToggle')?.addEventListener('click', ()=>{ $('#emojiRow')?.classList.toggle('hidden'); $('#threadText').focus(); });
emojiRow?.addEventListener('click', e=>{
  const b = e.target.closest('[data-emoji]'); if(!b) return;
  const inp = $('#threadText'); inp.value += b.dataset.emoji; inp.focus();
});
/* voice recording (demo: tap mic, tap again to send) */
let recording = false, recStart = 0, recTimer = null;
$('#voiceBtn')?.addEventListener('click', ()=>{
  if(!activeChat){ toast('আগে একটি চ্যাট খুলুন'); return; }
  const btn = $('#voiceBtn'), inp = $('#threadText');
  if(!recording){
    recording = true; recStart = Date.now();
    btn.classList.add('recording'); btn.textContent = '⏹';
    inp.placeholder = '● Recording… tap ⏹ to send voice';
    recTimer = setInterval(()=>{ const s = Math.floor((Date.now()-recStart)/1000); inp.placeholder = `● Recorded 0:${String(s).padStart(2,'0')} — tap ⏹ to send`; }, 500);
  } else {
    recording = false; clearInterval(recTimer);
    btn.classList.remove('recording'); btn.textContent = '🎤';
    inp.placeholder = 'Message… লিখুন';
    const secs = Math.max(1, Math.round((Date.now()-recStart)/1000));
    activeChat.msgs.push({from:'me', voice:secs, t:nowTime()});
    renderThread(); save();
    setTimeout(()=>{ if(activeChat){ activeChat.msgs.push({from:'them', text:'🎤 ভয়েস মেসেজ শুনলাম, ধন্যবাদ!', t:nowTime()}); renderThread(); save(); } }, 1400);
  }
});
function showTyping(show){
  const old = document.getElementById('typingBubble'); if(old) old.remove();
  if(show){
    const d = document.createElement('div');
    d.className = 'msg them'; d.id = 'typingBubble';
    d.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
    const box = $('#threadMsgs'); box.appendChild(d); box.scrollTop = box.scrollHeight;
  }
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
  showTyping(true);
  setTimeout(()=>{
    showTyping(false);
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
  if(S.user){
    hu.innerHTML = (S.user.photo ? `<img class="header-avatar" src="${S.user.photo}" alt="">` : '👋 ') + S.user.name.split(' ')[0];
    hu.classList.remove('hidden'); $('#authBtn').textContent = fmt(S.balance);
  }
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
  joinAgent(name, $('#agentPhone').value.trim(), $('#agentArea').value.trim());
  $('#agentOverlay').classList.add('hidden'); e.target.reset();
  toast(`✅ ধন্যবাদ <b>${name}</b>! Agent Code: <b>${S.agent.code}</b> — More → Agent Panel-এ ড্যাশবোর্ড খুলুন।`);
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
const TAB_LABELS = {
  en:{dialer:'Dialer', calls:'Calls', chats:'Chats', wallet:'Wallet', contacts:'Contacts', more:'More'},
  bn:{dialer:'ডায়ালার', calls:'কল', chats:'চ্যাট', wallet:'ওয়ালেট', contacts:'কন্ট্যাক্ট', more:'আরও'},
  ar:{dialer:'الاتصال', calls:'المكالمات', chats:'المحادثات', wallet:'المحفظة', contacts:'جهات', more:'المزيد'},
};
function setLang(lang){
  if(!['en','bn','ar'].includes(lang)) lang = 'en';
  S.lang = lang; save();
  $('#langEn')?.classList.toggle('active', lang==='en');
  $('#langBn')?.classList.toggle('active', lang==='bn');
  $('#langAr')?.classList.toggle('active', lang==='ar');
  document.documentElement.lang = lang;
  document.documentElement.dir = lang==='ar' ? 'rtl' : 'ltr';
  $$('[data-en]').forEach(el=>{ const v = el.dataset[lang]; if(v) el.innerHTML = v; });
  $$('.bottom-nav button').forEach(b=>{ const s = b.querySelector('small'); if(s && TAB_LABELS[lang][b.dataset.tab]) s.textContent = TAB_LABELS[lang][b.dataset.tab]; });
}
$('#langEn')?.addEventListener('click', ()=>setLang('en'));
$('#langBn')?.addEventListener('click', ()=>setLang('bn'));
$('#langAr')?.addEventListener('click', ()=>setLang('ar'));

/* ---------- misc ---------- */
$('#burger').addEventListener('click', ()=>$('#mainNav').classList.toggle('open'));
const MARQUEE = ['🇧🇩 Bangladesh ৳1.30/min','Grameenphone','Robi','Banglalink','Teletalk','Airtel','🇸🇦 Saudi Arabia','🇦🇪 UAE','🇶🇦 Qatar','🇰🇼 Kuwait','🇴🇲 Oman','🇲🇾 Malaysia','🇧🇭 Bahrain','🇮🇳 India'];
$('#marqueeTrack').innerHTML = [...MARQUEE, ...MARQUEE].map(m=>`<span>${m}</span>`).join('');

/* ---------- live support widget ---------- */
const SUPPORT_ANSWERS = {
  rate:'বাংলাদেশে কল মাত্র ৳1.30/min থেকে (GP), Robi ৳1.35/min। Rates সেকশনে SAR/AED/USD-তেও দেখতে পারবেন। Dialer-এ নম্বর টাইপ করলেই সাথে সাথে রেট ও টক টাইম দেখায়।',
  recharge:'Wallet → bKash/Nagad/Rocket বেছে টাকা যোগ করুন, অথবা More → Add Money-তে Bangla QR স্ক্যান করুন। Manual Send Money-তে TrxID দিলেও যোগ হয়। Demo-তে যেকোনো TrxID কাজ করবে।',
  promo:'Wallet-এর Promo Code বক্সে WELCOME10, BANGLA20 বা SAUDI50 লিখে Apply দিন — সাথে সাথে বোনাস যোগ হবে!',
  agent:'Agent হতে কোনো ইনভেস্ট লাগবে না! নিচের Agent সেকশনে ফ্রি আবেদন করুন। প্রতি রিচার্জে সর্বোচ্চ ১৫% কমিশন, ৳100 হলেই Cash Out।',
  balance:'ব্যালেন্স দেখতে Wallet ট্যাবে যান। Promo code, Ad দেখে আয় (দিনে ৫টা × ৳2) আর Referral থেকেও ফ্রি ব্যালেন্স পাওয়া যায়।',
  fallback:'ধন্যবাদ! আপনার মেসেজ পেয়েছি। একজন এজেন্ট শীঘ্রই রিপ্লাই দেবে। জরুরি হলে Dialer থেকে 121-এ ফ্রি কল করুন — বাংলা/English/عربي সাপোর্ট।',
};
function supportReply(text){
  const t = text.toLowerCase();
  if(/rate|রেট|দাম|price|cost|سعر/.test(t)) return SUPPORT_ANSWERS.rate;
  if(/recharge|রিচার্জ|bikash|bkash|বিকাশ|nagad|নগদ|add money|টাকা/.test(t)) return SUPPORT_ANSWERS.recharge;
  if(/promo|coupon|কুপন|প্রোমো|code/.test(t)) return SUPPORT_ANSWERS.promo;
  if(/agent|এজেন্ট|reseller|কমিশন|commission/.test(t)) return SUPPORT_ANSWERS.agent;
  if(/balance|ব্যালেন্স|wallet|ওয়ালেট/.test(t)) return SUPPORT_ANSWERS.balance;
  return SUPPORT_ANSWERS.fallback;
}
function supportAdd(text, from){
  const box = $('#supportMsgs'); if(!box) return;
  const d = document.createElement('div');
  d.className = 'msg ' + from; d.textContent = text;
  box.appendChild(d); box.scrollTop = box.scrollHeight;
}
function supportSend(text){
  const msg = (text||'').trim(); if(!msg) return;
  supportAdd(msg, 'me');
  const typingId = 'supportTyping';
  const box = $('#supportMsgs');
  const td = document.createElement('div');
  td.className = 'msg them'; td.id = typingId;
  td.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
  box.appendChild(td); box.scrollTop = box.scrollHeight;
  setTimeout(()=>{ document.getElementById(typingId)?.remove(); supportAdd(supportReply(msg), 'them'); }, 1000);
}
$('#supportFab')?.addEventListener('click', ()=>{
  const p = $('#supportPanel'); p.classList.toggle('hidden');
  if(!p.classList.contains('hidden')) $('#supportText')?.focus();
});
$('#supportClose')?.addEventListener('click', ()=>$('#supportPanel')?.classList.add('hidden'));
$('#supportForm')?.addEventListener('submit', e=>{
  e.preventDefault();
  const v = $('#supportText').value; $('#supportText').value = '';
  supportSend(v);
});
$$('[data-support-q]').forEach(b=>b.addEventListener('click', ()=>{
  const answers = {rate:'রেট কত?', recharge:'Recharge করতে সমস্যা হচ্ছে', promo:'Promo code কীভাবে ব্যবহার করব?', agent:'Agent হতে চাই, কীভাবে?'};
  supportSend(answers[b.dataset.supportQ] || b.textContent);
}));

/* ---------- init ---------- */
$$('.pay-method').forEach(x=>x.classList.toggle('selected', x.dataset.method===S.payMethod));
renderDial(); renderBalance(); renderTx(); renderRecent(); renderRates(); renderChatList(); renderCalc(); renderUser(); updateUnread();
renderCalls(); renderContacts(); renderBell(); renderFavorites(); setLang(S.lang || 'en');
