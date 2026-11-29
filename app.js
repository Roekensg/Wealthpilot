/* WealthPilot: transparent, browser-only investment research interface.
   Scores are heuristic, based on historical prices—not valuations or forecasts. */
(() => {
  'use strict';
  const $ = (selector, root=document) => root.querySelector(selector);
  const catalog = Array.isArray(window.WEALTHPILOT_CATALOG) ? window.WEALTHPILOT_CATALOG : [];
  const names = {alles:'Alles',etf:'ETF’s',aandelen:'Aandelen',obligaties:'Obligaties',vastgoed:'Vastgoed',goud:'Goud',geldmarkt:'Geldmarkt',crypto:'Crypto'};
  const riskNames = {defensief:'Defensief',gebalanceerd:'Gebalanceerd',groei:'Groeigericht'};
  const categoryIcons = {etf:'ETF',aandelen:'A',obligaties:'B',vastgoed:'V',goud:'Au',geldmarkt:'€',crypto:'₿'};
  const save = (key,value) => {try{localStorage.setItem('wp-'+key,JSON.stringify(value));}catch(e){}};
  const getSaved = (key,fallback) => {try{const v=JSON.parse(localStorage.getItem('wp-'+key));return v===null?fallback:v;}catch(e){return fallback;}};
  const state = {tab:'radar',category:'alles',risk:getSaved('risk','gebalanceerd'),horizon:getSaved('horizon',10),sort:getSaved('sort','score'),favorites:getSaved('favorites',[]),search:'',market:[],snapshot:null,fetching:false,modal:null,startCapital:getSaved('capital',5000),monthly:getSaved('monthly',250),calculatorYears:getSaved('years',10),offlineMode:true};
  if(!riskNames[state.risk]) state.risk='gebalanceerd';
  if(![1,2,3,5,10,15,20].includes(Number(state.horizon)))state.horizon=10;
  if(!Array.isArray(state.favorites))state.favorites=[];
  if(!['score','year','quarter','risk','name'].includes(state.sort))state.sort='score';

  const icons = {
    chart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85"><path d="M3 17l6-6 4 3 7-8"/><path d="M16 6h4v4"/></svg>',
    refresh:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M20 11a8 8 0 0 0-14.2-5L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14.2 5L21 15"/><path d="M21 20v-5h-5"/></svg>',
    star:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="m12 2 3.1 6.3 7 .99-5 4.9 1.18 6.95L12 17.9l-6.28 3.26 1.19-6.95-5-4.9 7-.99Z"/></svg>',
    shield:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>',
    search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/></svg>',
    info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7h.01"/></svg>',
    chevron:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg>',
    book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2Z"/><path d="M4 17a2 2 0 0 1 2-2h13"/><path d="M9 7h6"/></svg>',
    close:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>'
  };
  const esc = val => String(val ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const hasData = a => a && Number.isFinite(a.price) && Number.isFinite(a.change12m);
  const nf=(v,max=0) => new Intl.NumberFormat('nl-BE',{maximumFractionDigits:max,minimumFractionDigits:0}).format(v);
  const euro=v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? new Intl.NumberFormat('nl-BE',{style:'currency',currency:'EUR',maximumFractionDigits:2,minimumFractionDigits:2}).format(v) : '—';
  const pct=(v,dec=1) => Number.isFinite(v) ? `${v>0?'+':''}${nf(v,dec)}%` : '—';
  const price=a => Number.isFinite(a.price) ? new Intl.NumberFormat('nl-BE',{style:'currency',currency:a.currency||'EUR',minimumFractionDigits:2,maximumFractionDigits:2}).format(a.price) : '—';
  const cls=v => !Number.isFinite(v)?'neutral':v>0.001?'positive':v<-.001?'negative':'neutral';
  const saved=ticker => state.favorites.includes(ticker);
  const riskWord = a => {
    if(!hasData(a)) return a.category==='crypto'?'Zeer hoog':a.category==='obligaties'?'Gematigd':a.category==='goud'?'Wisselend':'Variabel';
    if(a.category==='crypto'||a.volatility>42) return 'Zeer hoog';
    if(a.volatility>27) return 'Hoog';
    if(a.volatility>17) return 'Gemiddeld';
    return 'Lager*';
  };
  const daysOld = date => {
    if(!date) return Infinity;
    const last = new Date(`${date}T20:00:00Z`);
    return Math.max(0,Math.floor((Date.now()-last.getTime())/86400000));
  };
  const freshness = () => {
    if(!state.market.length) return {status:'offline',text:'Nog geen echte beursgegevens · activeer de dagelijkse gegevensfeed'};
    const age=daysOld(state.snapshot?.latestTradingDay);
    const label=state.snapshot?.latestTradingDay ? new Intl.DateTimeFormat('nl-BE',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(`${state.snapshot.latestTradingDay}T12:00:00Z`)):'onbekend';
    return age>6?{status:'stale',text:`Oudere koersen · laatste beursdag ${label} · updates controleren`}:{status:'fresh',text:`Laatste beursdag ${label} · dagelijkse slotkoersen (niet realtime)`};
  };
  const isCategoryAllowed=() => true;
  function score(a){
    if(!hasData(a)) return null;
    const risk=state.risk, horizon=Number(state.horizon);
    const vol=a.volatility??35,dd=Math.abs(Math.min(0,a.drawdown??0));
    const r12=clamp(a.change12m,-32,40),r6=clamp(a.change6m??0,-24,30),r3=clamp(a.change3m??0,-18,25),trend=clamp(a.above200d??0,-28,24);
    if(horizon<=3){
      // A one-year goal cannot rely on historic momentum. Low-volatility alternatives take priority.
      const preference={geldmarkt:26,obligaties:0,etf:-22,aandelen:-30,vastgoed:-25,goud:-22,crypto:-48};
      const riskFactor=horizon===1?1.00:horizon===2?.77:.60;
      let s=72+(preference[a.category]??-20)+r3*.10+r12*.06
        -Math.max(0,vol-2.5)*riskFactor-Math.max(0,dd-1)*.48;
      if(a.category==='obligaties') s-=8; // Duration risk: these are NOT short-term government bonds.
      if(a.category==='crypto')s-=15;
      if(risk==='defensief')s+=a.category==='geldmarkt'?4:-4;
      return Math.round(clamp(s,10,94));
    }
    const horizonBonus=horizon>=15?1.12:horizon===5?.84:1;
    let s=62+r12*.30*horizonBonus+r6*.20+trend*.14;
    const target=risk==='defensief'?12:risk==='gebalanceerd'?23:37;
    s-=Math.max(0,vol-target)*(risk==='defensief'?.43:risk==='gebalanceerd'?.30:.17);
    s-=Math.max(0,dd-12)*.17;
    if(a.change6m>0&&a.above200d>0&&a.change1m<0&&a.change1m>-12)s+=3.4;
    const bias={
      defensief:{etf:4,aandelen:-9,obligaties:11,vastgoed:-4,goud:1,geldmarkt:8,crypto:-30},
      gebalanceerd:{etf:7,aandelen:0,obligaties:6,vastgoed:-1,goud:1,geldmarkt:0,crypto:-16},
      groei:{etf:5,aandelen:4,obligaties:-7,vastgoed:0,goud:-3,geldmarkt:-13,crypto:-7}
    };
    s+=(bias[risk]?.[a.category]??0);
    if(a.category==='etf'&&a.family==='global')s+=5;
    if(a.category==='aandelen'&&a.family==='conglomerate')s+=2;
    return Math.round(clamp(s,15,94));
  }
  function rankedCandidates(){
    const data = state.market.length ? state.market : catalog;
    const search=state.search.toLocaleLowerCase('nl-BE').trim();
    return data.filter(a=>(state.category==='alles'||a.category===state.category) && ( !search || [a.name,a.ticker,a.focus,a.category].join(' ').toLocaleLowerCase('nl-BE').includes(search)))
      .filter(isCategoryAllowed)
      .map(a=>({...a,match:score(a)}))
      .sort((a,b)=>(b.match??-1)-(a.match??-1)||a.name.localeCompare(b.name));
  }
  function takeTop(items){
    const limit = 30;
    if(!state.market.length) return items.slice(0, limit);
    if(state.category !== 'alles' || state.search) return items.slice(0, limit);
    // Keep broad categories visible; avoid ranking thirty nearly identical ETFs.
    const pool = items.slice(), result = [], byCategory = {}, byFamily = {};
    const allowed = [...new Set(pool.map(a => a.category))];
    for(const category of allowed){
      const idx = pool.findIndex(a => a.category === category);
      if(idx < 0 || result.length >= limit) continue;
      const item = pool.splice(idx,1)[0];
      result.push(item);
      byCategory[item.category] = 1;
      byFamily[item.family] = 1;
    }
    while(result.length < limit && pool.length){
      let pick = 0, highest = -Infinity;
      for(let i=0;i<pool.length;i++){
        const a=pool[i];
        const adjusted=(a.match??0)-(byCategory[a.category]||0)*1.8-(byFamily[a.family]||0)*5;
        if(adjusted>highest){highest=adjusted;pick=i;}
      }
      const item=pool.splice(pick,1)[0];
      result.push(item);
      byCategory[item.category]=(byCategory[item.category]||0)+1;
      byFamily[item.family]=(byFamily[item.family]||0)+1;
    }
    return result;
  }
  function sortedCandidates(items){
    const c=[...items];
    const by=(f,desc=true)=>c.sort((a,b)=>{
      const x=f(a),y=f(b),nx=Number.isFinite(x)?x:(desc?-Infinity:Infinity),ny=Number.isFinite(y)?y:(desc?-Infinity:Infinity);
      return (desc?ny-nx:nx-ny)||(b.match??-1)-(a.match??-1)||a.name.localeCompare(b.name);
    });
    if(state.sort==='year')return by(a=>a.change12m);
    if(state.sort==='quarter')return by(a=>a.change3m);
    if(state.sort==='risk')return by(a=>a.volatility,false);
    if(state.sort==='name')return c.sort((a,b)=>a.name.localeCompare(b.name,'nl-BE'));
    return c;
  }
  function displayedCandidates(){return sortedCandidates(takeTop(rankedCandidates()));}
  function why(a){
    if(!hasData(a))return a.description;
    const parts=[];
    if(a.category==='etf'&&a.family==='global')parts.push('brede wereldspreiding');
    else if(a.category==='obligaties')parts.push('obligatieblootstelling');
    else parts.push(a.focus.toLocaleLowerCase('nl-BE'));
    if(a.above200d>3)parts.push('opwaartse langetermijntrend');
    else if(a.above200d<-4)parts.push('koers onder 200-daags gemiddelde');
    if(a.change1m<0&&a.change1m>-12&&a.change6m>0)parts.push('recente terugval na eerdere stijging');
    return parts.join(' · ');
  }
  function sparkline(a,large=false){
    const v=Array.isArray(a.history)?a.history.filter(x=>Number.isFinite(x)):[];
    if(v.length<4)return '<div class="trend-empty">Nog geen grafiek</div>';
    const width=large?460:110,height=large?105:43,pad=large?5:3;
    const min=Math.min(...v),max=Math.max(...v);const range=Math.max(.0001,max-min);
    const points=v.map((x,i)=>`${(pad+(i/(v.length-1))*(width-2*pad)).toFixed(1)},${(height-pad-((x-min)/range)*(height-2*pad)).toFixed(1)}`).join(' ');
    const color=v[v.length-1]>=v[0]?'#1b9e86':'#d76d70';
    const last=points.split(' ').pop().split(',');
    return `<svg class="trend" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Historische koersontwikkeling laatste 12 maanden"><polyline fill="none" stroke="${color}" stroke-width="${large?2.2:1.9}" stroke-linejoin="round" stroke-linecap="round" points="${points}"/><circle cx="${last[0]}" cy="${last[1]}" r="${large?3.5:2.5}" fill="${color}"/></svg>`;
  }
  function categoryLogo(a){
    const acronym=(categoryIcons[a.category]||'A');
    return `<div class="asset-logo ${esc(a.category)}" aria-hidden="true">${acronym}</div>`;
  }
  function assetCard(a,index){
    const valid=hasData(a),isFav=saved(a.ticker);
    const scoreTxt=valid?`<span class="score-num">${a.match??score(a)}</span><span class="score-unit">/ 100</span>`:'<span class="score-num placeholder">—</span>';
    const desc=valid?'Interessescore':'Geen koersdata';
    return `<article class="asset-card" data-action="detail" data-ticker="${esc(a.ticker)}" role="button" tabindex="0" aria-label="Details ${esc(a.name)}">
      <div class="asset-head">${state.market.length?`<span class="asset-rank">${String(index+1).padStart(2,'0')}</span>`:''}${categoryLogo(a)}<div class="asset-title"><h3>${esc(a.name)}</h3><p>${esc(a.ticker)} &nbsp;·&nbsp; ${esc(names[a.category]||a.category)} &nbsp;·&nbsp; ${esc(a.focus)}</p></div><button class="star ${isFav?'saved':''}" type="button" data-action="favorite" data-ticker="${esc(a.ticker)}" aria-label="${isFav?'Uit favorieten verwijderen':'Bewaren in favorieten'}" aria-pressed="${isFav}">${icons.star}</button></div>
      <div class="asset-mid"><div class="asset-scoreline"><div class="score-inline">${scoreTxt}</div><span class="score-descr">${desc}</span></div>${sparkline(a)}</div>
      <div class="asset-metrics"><div><span class="metric-label">12 maanden</span><strong class="metric-value ${cls(a.change12m)}">${pct(a.change12m)}</strong></div><div><span class="metric-label">Risico</span><strong class="metric-value">${riskWord(a)}</strong></div><div><span class="metric-label">Laatste koers</span><strong class="metric-value">${price(a)}</strong></div></div>
      <div class="asset-bottom"><span class="reason">${esc(why(a))}</span><span class="more">Bekijk analyse ›</span></div>
    </article>`;
  }
  function header(){return `<div class="topbar"><div class="brand"><div class="logo" aria-hidden="true">${icons.chart}</div><div class="wordmark">wealth<span>pilot</span></div></div><div class="top-actions"><button type="button" class="icon-button" data-action="help" aria-label="Uitleg en installeren">${icons.info}</button><button type="button" class="icon-button ${state.fetching?'refresh-spin':''}" data-action="refresh" aria-label="Laatste gepubliceerde beursdata ophalen">${icons.refresh}</button></div></div>`;}

  const categoryGuide = {
    etf:['Brede aandelen-ETF’s','Vaak een brede basis voor een lange beleggingshorizon.'],
    aandelen:['Losse aandelen','Meer concentratierisico dan een breed gespreid fonds.'],
    obligaties:['Obligatie-ETF’s','Rente- en looptijdrisico blijven bestaan; niet allemaal geschikt voor 1 jaar.'],
    vastgoed:['Beursgenoteerd vastgoed','REIT’s kunnen sterk meebewegen met rente en de aandelenmarkt.'],
    goud:['Goudproducten','Geen rente of dividend; voornamelijk een aanvullende blootstelling.'],
    geldmarkt:['EUR-geldmarkt-ETF’s','Lager koersrisico mogelijk, maar geen bankdeposito of kapitaalgarantie.'],
    crypto:['Cryptovaluta','Zeer speculatief; kan fors in waarde dalen.']
  };
  function preferredCategory(){
    if(Number(state.horizon)<=3)return 'geldmarkt';
    if(state.risk==='defensief')return 'obligaties';
    return 'etf';
  }
  function guidance(){
    const h=Number(state.horizon),type=preferredCategory(),short=h<=3;
    const message=short
      ? 'Voor geld dat je binnen '+h+' jaar nodig hebt, verdient kapitaalbehoud prioriteit. Vergelijk ook spaar- en termijnrekeningen: die staan niet in deze beursradar. Geldmarkt-ETF’s kunnen schommelen en hebben geen depositogarantie.'
      : type==='obligaties'
        ? 'Bij een defensiever profiel kunnen kwalitatieve obligaties een bouwsteen zijn, eventueel samen met breed gespreide aandelen-ETF’s. Let op rente- en looptijdrisico.'
        : 'Bij langere looptijden is een wereldwijd gespreide aandelen-ETF vaak een logisch vertrekpunt voor onderzoek. Individuele aandelen zijn eerder aanvullingen en rendement is nooit zeker.';
    return `<section class="guide-panel" aria-label="Indicatie beleggingscategorie">
      <div class="guide-kicker">CATEGORIE VOOR JOUW HORIZON · ${h} JAAR</div>
      <h2>${short?'Eerst zekerheid, dan rendement.':'Welke categorie past het best?'}</h2>
      <p>${esc(message)}</p>
      <div class="guide-bottom"><span>Te onderzoeken: <strong>${esc(names[type])}</strong></span><button type="button" class="guide-button" data-action="category" data-category="${type}">Bekijk categorie ›</button></div>
      <p class="guide-caveat">Algemene indicatie op basis van termijn en risicovoorkeur, geen persoonlijk advies of oordeel over de actuele aankoopprijs.</p>
    </section>`;
  }
  function categoryOverview(){
    const all=state.market.length?state.market:catalog;
    return `<section class="type-overview" aria-label="Alle beleggingscategorieën">
      <div class="section-head"><div><h2>Beleggingen per type</h2><p>Bekijk iedere categorie afzonderlijk</p></div></div>
      <div class="type-grid">${Object.keys(names).filter(key=>key!=='alles').map(key=>{
        const found=all.filter(a=>a.category===key).length,active=preferredCategory()===key;
        return `<button type="button" class="type-tile ${active?'preferred':''}" data-action="category" data-category="${key}">
          <span class="type-tile-top"><strong>${esc(names[key])}</strong><span>${found}</span></span>
          <small>${esc(categoryGuide[key]?.[1]||'Bekijk afzonderlijk')}</small>
          ${active?'<em>Te onderzoeken voor jouw profiel</em>':''}
        </button>`;
      }).join('')}</div>
    </section>`;
  }
  function typesView(){
    const all=state.market.length?state.market:catalog;
    return `${header()}<div class="eyebrow">ALLE BELEGGINGSTYPES</div><h1 class="page-title">Per categorie.</h1>
      <p class="intro-line">Alle soorten beleggingen apart, met een korte uitleg en hun best scorende kandidaten. De score voorspelt geen rendement.</p>
      ${guidance()}
      ${Object.keys(names).filter(key=>key!=='alles').map(key=>{
        const items=sortedCandidates(all.filter(a=>a.category===key).map(a=>({...a,match:score(a)})).sort((a,b)=>(b.match??-1)-(a.match??-1)||a.name.localeCompare(b.name)));
        return `<details class="type-group" ${key===preferredCategory()?'open':''}>
          <summary><span class="type-group-summary"><strong>${esc(names[key])}</strong><small>${esc(categoryGuide[key]?.[1]||'')} · ${items.length} gevolgd</small></span><span class="type-expand">⌄</span></summary>
          <div class="type-group-content"><p>${esc(categoryGuide[key]?.[0]||names[key])}</p>
          <div class="cards">${items.slice(0,5).map((a,i)=>assetCard(a,i)).join('')}</div>
          <button type="button" class="type-all-button" data-action="category" data-category="${key}">Bekijk alle ${esc(names[key])} ›</button></div>
        </details>`;
      }).join('')}
      <p class="note">Voor kortere termijnen verdienen zekerheid, liquiditeit en kosten extra aandacht. Een score is geen voorspelling of koopadvies.</p>`;
  }
  function home(){
    const freshnessValue=freshness(),choices=displayedCandidates(),count=state.market.length||catalog.length,quoted=state.market.length>0;
    return `${header()}<section class="hero"><div class="eyebrow">JE PERSOONLIJKE BELEGGINGSRADAR</div><h1>Groei begint met overzicht.</h1><p>30 onderzoekskandidaten, helder per type en beleggingshorizon. Geen daghandel.</p><div class="hero-meta"><span>${count} beleggingen in de radar</span><span class="hero-pill">HORIZON ${Number(state.horizon)} JAAR</span></div></section>
      <div class="statusbar"><span class="dot ${freshnessValue.status==='fresh'?'':freshnessValue.status}"></span><span>${esc(freshnessValue.text)}</span></div>
      ${!quoted?`<div class="notice">${icons.info}<span><strong>Voorbeeldselectie, geen actuele top 30.</strong> De app bevat al een beleggingencatalogus. De echte scores, grafieken en rangschikking verschijnen zodra de marktdataverbinding op GitHub Pages draait.</span></div>`:''}
      ${Number(state.horizon)<=3?'<div class="notice">⚠️ <span><strong>Let op bij 1–3 jaar:</strong> aandelen, vastgoed, goud en crypto kunnen aanzienlijk in waarde dalen. Voor een vast spaardoel kan een spaar- of termijnrekening buiten deze radar passender zijn.</span></div>':''}
      ${guidance()}
      ${state.category==='alles'&&!state.search?categoryOverview():''}
      <div class="section-head"><div><h2>${state.category==='alles'?'De top 30':`Per categorie · ${names[state.category]}`}</h2><p>${quoted?'Gerangschikt op trends, spreiding en risico':'Voorbeeld van de beleggingen die worden opgevolgd'}</p></div><button type="button" class="text-link" data-action="method">Hoe werkt dit? ›</button></div>
      <div class="controls"><label class="control"><div><span class="control-label">Jouw risicoprofiel</span><select id="risk-input" data-setting="risk" aria-label="Risicoprofiel"><option value="defensief" ${state.risk==='defensief'?'selected':''}>Defensief</option><option value="gebalanceerd" ${state.risk==='gebalanceerd'?'selected':''}>Gebalanceerd</option><option value="groei" ${state.risk==='groei'?'selected':''}>Groeigericht</option></select></div><span class="chevron">⌄</span></label><label class="control"><div><span class="control-label">Beleggingshorizon</span><select id="horizon-input" data-setting="horizon" aria-label="Beleggingshorizon"><option value="1" ${state.horizon==1?'selected':''}>1 jaar</option><option value="2" ${state.horizon==2?'selected':''}>2 jaar</option><option value="3" ${state.horizon==3?'selected':''}>3 jaar</option><option value="5" ${state.horizon==5?'selected':''}>5 jaar</option><option value="10" ${state.horizon==10?'selected':''}>10 jaar</option><option value="15" ${state.horizon==15?'selected':''}>15 jaar</option><option value="20" ${state.horizon==20?'selected':''}>20 jaar</option></select></div><span class="chevron">⌄</span></label></div>
      <div class="filters" role="group" aria-label="Beleggingstype">${Object.entries(names).map(([key,value])=>`<button type="button" class="pill ${state.category===key?'active':''}" data-action="category" data-category="${key}" aria-pressed="${state.category===key}">${value}</button>`).join('')}</div>
      <div class="sorting-bar"><label for="sort-input">Sorteren op <select id="sort-input" data-setting="sort">
        <option value="score" ${state.sort==='score'?'selected':''}>Interessescore</option>
        <option value="year" ${state.sort==='year'?'selected':''}>Rendement 1 jaar</option>
        <option value="quarter" ${state.sort==='quarter'?'selected':''}>Rendement 3 maanden</option>
        <option value="risk" ${state.sort==='risk'?'selected':''}>Laagste volatiliteit</option>
        <option value="name" ${state.sort==='name'?'selected':''}>Naam A–Z</option>
      </select></label><span>Maximaal 30 keuzes</span></div>
      <label class="search-wrap">${icons.search}<input id="search-field" placeholder="Zoek een aandeel, ETF, ticker…" type="search" autocomplete="off" value="${esc(state.search)}" aria-label="Zoek beleggingen"></label>
      <div class="list-subhead"><span id="result-label">${quoted?'Analyses op basis van slotkoersen':'Onderzoeksuniversum zonder actuele rangschikking'}</span><b id="count-label">${choices.length} getoond</b></div>
      <div class="cards" id="asset-list">${choices.length?choices.map(assetCard).join(''):`<div class="empty"><h3>Geen resultaten</h3><p>Probeer een andere zoekterm of categorie.</p></div>`}</div>
      <p class="note">Geen persoonlijk koopadvies · Geen garantie op rendement · Historische prestaties voorspellen de toekomst niet. De score gebruikt geen bedrijfswaarderingen.</p>`;
  }
  function favoritesView(){
    const all=state.market.length?state.market:catalog;
    const favs=state.favorites.map(t=>all.find(a=>a.ticker===t)).filter(Boolean);
    return `${header()}<div class="eyebrow">JOUW PERSOONLIJKE LIJST</div><h1 style="font-size:30px;margin:9px 0 0">Bewaard</h1><p class="intro-line">Volg interessante beleggingen zonder direct te kopen. Je bewaarlijst blijft lokaal op deze iPhone staan.</p>
    <div class="stats"><div class="stat"><strong>${favs.length}</strong><span>Bewaard</span></div><div class="stat"><strong>${new Set(favs.map(x=>x.category)).size}</strong><span>Categorieën</span></div><div class="stat"><strong>${favs.filter(hasData).length}</strong><span>Met koersdata</span></div></div>
    ${favs.length?`<div class="cards">${favs.map((a,i)=>assetCard({...a,match:score(a)},i)).join('')}</div>`:`<div class="empty">${icons.star}<h3>Nog niets bewaard</h3><p>Tik op het sterretje bij een ETF, aandeel of andere belegging om een persoonlijke volglijst aan te leggen.</p><button class="primary-button secondary-button" data-action="tab" data-tab="radar">Ontdek beleggingen</button></div>`}
    <p class="note">Je gegevens blijven in je browser. Deze app koppelt niet aan een broker en voert geen transacties uit.</p>`;
  }
  function projectedValue(initial,monthly,years,annual){
    const r=Math.pow(1+annual,1/12)-1,n=years*12;
    return initial*Math.pow(1+r,n)+monthly*(Math.pow(1+r,n)-1)/r;
  }
  function insight(){
    const count=state.market.length,values=[.03,.05,.07].map(rate=>projectedValue(Math.max(0,+state.startCapital||0),Math.max(0,+state.monthly||0),Math.max(1,+state.calculatorYears||1),rate));
    const total=Math.max(0,+state.startCapital||0)+Math.max(0,+state.monthly||0)*12*(Math.max(1,+state.calculatorYears||1));
    return `${header()}<div class="eyebrow">INZICHT EN SIMULATIE</div><h1 style="font-size:30px;margin:9px 0 0">Denk in jaren.</h1><p class="intro-line">Een sterke belegging bouw je meestal met spreiding, discipline en tijd — niet door elke koersbeweging te volgen.</p>
    <section class="small-card"><div class="eyebrow">VERMOGENSSIMULATOR</div><h3 style="margin-top:6px">Wat kan periodiek beleggen opbouwen?</h3><p>Voorbeeldberekening met vaste jaarlijkse groeipercentages, zonder garantie.</p><div class="form-row"><label for="cap-input">Startbedrag (€)</label><input data-calc="startCapital" id="cap-input" type="number" min="0" max="100000000" step="500" value="${state.startCapital}"></div><div class="form-row"><label for="month-input">Per maand (€)</label><input data-calc="monthly" id="month-input" type="number" min="0" max="10000000" step="50" value="${state.monthly}"></div><div class="form-row"><label for="years-input">Aantal jaren</label><input data-calc="calculatorYears" id="years-input" type="number" min="1" max="50" step="1" value="${state.calculatorYears}"></div><div class="mini-divider"></div><div class="key-value"><span>Totaal zelf ingelegd</span><b id="own-invested">${euro(total)}</b></div><div class="scenario-row" id="scenarios">${[3,5,7].map((p,i)=>`<div class="scenario"><span>${p}% per jaar</span><strong>${euro(values[i]).replace(/,00(?=\s*€)/,'')}</strong><small>hypothetisch</small></div>`).join('')}</div><p class="source">Vereenvoudigde samengestelde-rente-berekening. Geen verwachting, inflatiecorrectie, belasting of transactiekosten. In werkelijkheid wisselen rendementen en zijn verliezen mogelijk.</p></section>
    <section class="small-card"><div class="eyebrow">HET MODEL</div><h3 style="margin-top:7px">Hoe worden de 30 kandidaten geselecteerd?</h3><p>De app rangschikt ${count||'maximaal 40'} beleggingen op een transparante interesse-indicatie. De score is geen koop- of waardeoordeel.</p><ol class="method-list"><li><b>Koersontwikkeling:</b> prestaties over 6 en 12 maanden en positie tegenover het 200-daags gemiddelde.</li><li><b>Risico:</b> koersschommelingen en afstand tot recente toppen worden meegewogen.</li><li><b>Persoonlijke afstemming:</b> defensief, gebalanceerd of groei en de gekozen horizon beïnvloeden de score.</li><li><b>Spreiding:</b> de algemene top 30 beperkt dubbels en spreidt over categorieën; de selectie is geen portefeuille.</li></ol><div class="mini-divider"></div><p><b>Belangrijke beperking:</b> er worden geen koers-winstverhoudingen, cashflowwaarderingen, schuldratio’s, ETF-kosten of actuele nieuwsrisico’s beoordeeld. Een sterk koersverloop maakt een belegging dus niet automatisch aantrekkelijk geprijsd.</p></section>
    <section class="small-card"><div class="eyebrow">GEGEVENS</div><h3 style="margin-top:6px">Databron en verversing</h3><div class="key-value"><span>Instrumenten met koersdata</span><b>${state.market.length} / ${catalog.length}</b></div><div class="key-value"><span>Laatste beursdag</span><b>${esc(state.snapshot?.latestTradingDay||'Nog niet geladen')}</b></div><div class="key-value"><span>Bron</span><b>Yahoo Finance / yfinance</b></div><p>Marktdata worden na het publiceren normaal iedere beursnacht opgehaald. Een update kan vertraagd zijn of mislukken. De verversknop controleert of een nieuwe snapshot is gepubliceerd; hij haalt geen intraday-beursdata op.</p><button type="button" class="primary-button secondary-button" data-action="refresh">Controleer op nieuwe gegevens</button></section>
    <p class="note">Voor Belgische beleggers: bekijk altijd de productdocumentatie, brokerbeschikbaarheid, fiscaliteit en risico’s vóór je belegt.</p>`;
  }
  function details(ticker){
    const a=(state.market.length?state.market:catalog).find(x=>x.ticker===ticker)||catalog.find(x=>x.ticker===ticker);
    if(!a)return '';
    const valid=hasData(a),m=score(a);
    return `<div class="modal-layer" data-action="close-layer"><section class="modal" role="dialog" aria-modal="true" aria-label="Analyse ${esc(a.name)}"><div class="grabber"></div><div class="modal-header"><div class="modal-title">${categoryLogo(a)}<div><h2>${esc(a.name)}</h2><p>${esc(a.ticker)} · ${esc(names[a.category]||a.category)} · ${esc(a.currency)}</p></div></div><button class="close-btn" data-action="close" aria-label="Sluiten">×</button></div>
    <div class="modal-chart"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><span class="eyebrow">KOERSVERLOOP · CA. 12 MAANDEN</span><strong class="${cls(a.change12m)}" style="font-size:12px">${pct(a.change12m)}</strong></div>${valid?sparkline(a,true):'<div style="height:90px;display:grid;place-items:center;color:#acb7c5;font-size:12px">Nog geen koersgrafiek beschikbaar</div>'}</div>
    <div class="modal-metrics"><div class="modal-metric"><span>Interessescore</span><strong>${m===null?'—':m+' / 100'}</strong></div><div class="modal-metric"><span>Laatste koers</span><strong>${price(a)}</strong></div><div class="modal-metric"><span>Koers in euro</span><strong>${euro(a.priceEUR)}</strong></div><div class="modal-metric"><span>Risicoklasse*</span><strong>${riskWord(a)}</strong></div><div class="modal-metric"><span>Laatste 6 maanden</span><strong class="${cls(a.change6m)}">${pct(a.change6m)}</strong></div><div class="modal-metric"><span>Vanaf 12m top</span><strong class="${cls(a.drawdown)}">${pct(a.drawdown)}</strong></div><div class="modal-metric"><span>Jaarlijkse volatiliteit*</span><strong>${pct(a.volatility)}</strong></div><div class="modal-metric"><span>T.o.v. 200d gemiddelde</span><strong class="${cls(a.above200d)}">${pct(a.above200d)}</strong></div></div>
    <div class="modal-section"><h3>Waarom bekijken?</h3><p>${esc(a.description)} ${valid?`De score weerspiegelt onder meer ${esc(why(a))}.`:'Er zijn nog geen recente beursgegevens beschikbaar voor een onderbouwde scoreschatting.'}</p></div>
    <div class="modal-section"><h3>Waar moet je op letten?</h3><p>${esc(a.caution)} ${a.currency==='USD'?'De waarde in euro wordt bovendien beïnvloed door de EUR/USD-wisselkoers.':''}</p></div>
    <div class="modal-section"><h3>Praktische informatie</h3><p>De getoonde koers is indicatief en kan vertraagd zijn. Bij een ETF of ETC: controleer ISIN, distributiebeleid, fondskosten, beursnotering en fiscaliteit bij jouw broker.</p></div>
    <button type="button" class="primary-button ${saved(a.ticker)?'secondary-button':''}" data-action="favorite" data-ticker="${esc(a.ticker)}">${saved(a.ticker)?'★ Verwijderen uit bewaarlijst':'☆ Bewaar in mijn lijst'}</button>
    <p class="modal-foot">* Volatiliteit en risicoklasse zijn ruwe indicatoren, geen gereguleerde risicoclassificatie. Een daling van 100% blijft voor bepaalde activa mogelijk. Historische prestaties bieden geen garantie voor toekomstige resultaten.</p></section></div>`;
  }
  function help(){
    return `<div class="modal-layer" data-action="close-layer"><section class="modal" role="dialog" aria-modal="true" aria-label="WealthPilot gebruiken">
      <div class="grabber"></div><div class="modal-header"><h2>WealthPilot op je iPhone</h2><button class="close-btn" data-action="close" aria-label="Sluiten">×</button></div>
      <div class="modal-section"><h3>Altijd de actuele app</h3><p>WealthPilot staat online via GitHub Pages. Je hoeft hem na verbeteringen niet opnieuw te installeren. Open hem opnieuw met internet om de laatste versie te krijgen. De koersgegevens zijn dagelijkse slotkoersen, niet realtime.</p></div>
      <div class="modal-section"><h3>Radar · 30 kandidaten</h3><p>Selecteer je risicoprofiel en je termijn, van 1 tot 20 jaar. Kies een categorie of sorteer op score, historisch rendement, volatiliteit of naam. De lijst is geen koopadvies.</p></div>
      <div class="modal-section"><h3>Types · apart vergelijken</h3><p>Open het tabblad Types om alle categorieën afzonderlijk te bekijken. De aanbeveling is een algemene indicatie volgens jouw horizon; de app beoordeelt nog geen intrinsieke waarde of actuele waarderingsratio's.</p></div>
      <div class="modal-section"><h3>Voor 1 tot 3 jaar</h3><p>Bij korte doelen zijn zekerheid en liquiditeit bijzonder belangrijk. Een spaar- of termijnrekening kan geschikter zijn dan beleggen. Geldmarkt-ETF's hebben geen depositogarantie en kunnen verlies opleveren.</p></div>
      <div class="modal-section"><h3>Op beginscherm installeren</h3><p>Open deze website in Safari, tik op Deel → Zet op beginscherm → Voeg toe. Heb je het app-icoon al? Dan is opnieuw installeren niet nodig.</p></div>
    </section></div>`;
  }
  function modal(){return state.modal === 'help'||state.modal==='method'?help():state.modal?.startsWith('detail:')?details(state.modal.slice(7)):'';}
  function nav(){return `<nav class="bottom-nav" aria-label="Navigatie"><div class="nav-inner">${[['radar',icons.chart,'Radar'],['types',icons.book,'Types'],['favorites',icons.star,'Bewaard'],['insight',icons.chart,'Inzicht']].map(([key,icon,label])=>`<button class="nav-item ${state.tab===key?'active':''}" data-action="tab" data-tab="${key}" aria-current="${state.tab===key?'page':'false'}">${icon}<span>${label}</span></button>`).join('')}</div></nav>`;}
  function render(){
    const app=$('#app');
    app.innerHTML=`<main class="main">${state.tab==='radar'?home():state.tab==='types'?typesView():state.tab==='favorites'?favoritesView():insight()}</main>${nav()}${modal()}`;
    document.body.style.overflow=state.modal?'hidden':'';
  }
  function renderCardArea(){
    if(state.tab!=='radar')return;
    const el=$('#asset-list');if(!el)return;
    const c=displayedCandidates();
    el.innerHTML=c.length?c.map(assetCard).join(''):'<div class="empty"><h3>Geen resultaten</h3><p>Probeer een andere zoekterm of categorie.</p></div>';
    if($('#count-label'))$('#count-label').textContent=`${c.length} getoond`;
  }
  async function refresh(){
    if(state.fetching)return;
    state.fetching=true;render();
    try{
      const response=await fetch(`./data/market.json?v=${Date.now()}`,{cache:'no-store'});
      if(!response.ok)throw new Error('Netwerkrespons '+response.status);
      const data=await response.json();
      if(Array.isArray(data.instruments)&&data.instruments.length>=8){
        state.snapshot=data;
        state.market=data.instruments.filter(hasData).map(x=>({...catalog.find(c=>c.ticker===x.ticker),...x}));
        state.offlineMode=false;
      }else if(!state.market.length){
        state.snapshot=data;
        state.offlineMode=true;
      }
    }catch(err){console.warn('Geen nieuwe marktgegevens:',err.message);}
    state.fetching=false;render();
  }
  document.addEventListener('click',event=>{
    const target=event.target.closest('[data-action]');if(!target)return;
    const action=target.dataset.action;
    if(action==='close-layer'&&event.target!==target)return;
    if(action==='favorite'){
      event.stopPropagation();const ticker=target.dataset.ticker;
      state.favorites=saved(ticker)?state.favorites.filter(t=>t!==ticker):[...state.favorites,ticker];
      save('favorites',state.favorites);render();return;
    }
    if(action==='tab'){
      state.tab=target.dataset.tab;state.category='alles';state.search='';state.modal=null;render();window.scrollTo(0,0);return;
    }
    if(action==='category'){state.tab='radar';state.category=target.dataset.category;state.search='';render();window.scrollTo(0,0);return;}
    if(action==='detail'){state.modal=`detail:${target.dataset.ticker}`;render();return;}
    if(action==='close'||action==='close-layer'){state.modal=null;render();return;}
    if(action==='help'||action==='method'){state.modal='help';render();return;}
    if(action==='refresh'){refresh();return;}
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&state.modal){state.modal=null;render();return;}
    if((event.key==='Enter'||event.key===' ')&&event.target.matches('.asset-card')){
      event.preventDefault();state.modal='detail:'+event.target.dataset.ticker;render();
    }
  });
  document.addEventListener('change',event=>{
    if(event.target.dataset.setting){
      const k=event.target.dataset.setting;state[k]=k==='horizon'?Number(event.target.value):event.target.value;
      save(k,state[k]);render();
    }
    if(event.target.dataset.calc){
      const k=event.target.dataset.calc;let val=Number(event.target.value);
      if(!Number.isFinite(val)) val=0;
      state[k]=clamp(val,k==='calculatorYears'?1:0,k==='calculatorYears'?50:100000000);
      save(k,state[k]);render();
    }
  });
  document.addEventListener('input',event=>{
    if(event.target.id==='search-field'){state.search=event.target.value;renderCardArea();}
  });
  if('serviceWorker' in navigator&&location.protocol==='https:'){
    navigator.serviceWorker.register('./sw.js').catch(()=>{});
    let reloading=false;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      if(!reloading){reloading=true;window.location.reload();}
    });
  }
  render();refresh();
})();
