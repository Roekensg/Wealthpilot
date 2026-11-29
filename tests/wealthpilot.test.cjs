/* Node smoke tests: no third-party dependencies and no real market feed. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const catalogCtx={window:{}};
vm.runInNewContext(fs.readFileSync('catalog.js','utf8'),catalogCtx);
const catalog=catalogCtx.window.WEALTHPILOT_CATALOG;
assert.ok(Array.isArray(catalog));
assert.ok(catalog.length>=42,'40 original + 2 short-term instruments');
assert.equal(new Set(catalog.map(x=>x.ticker)).size,catalog.length,'unique tickers');
const types=['etf','aandelen','obligaties','vastgoed','goud','geldmarkt','crypto'];
for(const type of types) assert.ok(catalog.some(a=>a.category===type),type+' in catalog');
const sample={schemaVersion:1,latestTradingDay:'2026-11-27',instruments:catalog.map(a=>({
 ...a,price:100,priceEUR:100,change1m:1,change3m:2,change6m:4,
 change12m:a.category==='geldmarkt'?2.5:9,
 volatility:a.category==='geldmarkt'?.6:22,
 drawdown:a.category==='geldmarkt'?-0.3:-12,
 above200d:2,history:[95,97,100]
}))};
const listeners={},app={innerHTML:''},storage=new Map();
const document={
 querySelector:s=>s==='#app'?app:null,
 addEventListener:(name,fn)=>{listeners[name]=fn;},
 body:{style:{}}
};
const window={WEALTHPILOT_CATALOG:catalog,scrollTo(){},location:{reload(){}}};
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
const navigator={};
vm.runInNewContext(fs.readFileSync('app.js','utf8'),{
 window,document,localStorage,navigator,location:{protocol:'http:'},
 fetch:async()=>({ok:true,json:async()=>sample}),console,URL,Intl,Date
});
function click(dataset){
 listeners.click({target:{dataset:{},closest:()=>({dataset})},stopPropagation(){}});
}
function change(setting,value){
 listeners.change({target:{dataset:{setting},value}});
}
(async()=>{
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(app.innerHTML,/De top 30/);
 assert.match(app.innerHTML,/30 getoond/);
 assert.match(app.innerHTML,/Beleggingen per type/);
 assert.match(app.innerHTML,/42 beleggingen/);
 change('horizon','1');
 assert.match(app.innerHTML,/1 jaar/);
 assert.match(app.innerHTML,/Eerst zekerheid, dan rendement/);
 assert.match(app.innerHTML,/Let op bij 1–3 jaar/);
 change('sort','risk');
 assert.equal(JSON.parse(storage.get('wp-sort')),'risk');
 click({action:'tab',tab:'types'});
 assert.match(app.innerHTML,/Per categorie/);
 for(const label of ['ETF’s','Aandelen','Obligaties','Vastgoed','Goud','Geldmarkt','Crypto'])assert.ok(app.innerHTML.includes(label),'missing type '+label);
 click({action:'category',category:'geldmarkt'});
 assert.match(app.innerHTML,/Per categorie · Geldmarkt/);
 assert.match(app.innerHTML,/2 getoond/);
 change('horizon','10');
 assert.match(app.innerHTML,/10 jaar/);
 console.log('WealthPilot smoke tests OK: 42 listings, top 30, types, 1-year setting, sort, category view');
})().catch(err=>{console.error(err);process.exitCode=1;});
