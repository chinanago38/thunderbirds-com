'use strict';
// inject.js — パンくず（見える1行）と JSON-LD を1ページへ入れる・外す（12/22）。ほかの物に頼らない1ファイル。各リポの tools/ に写しても動く。
//   inject(html, {crumbs:[{name,url}...最後が今のページ], origin, visible, ld:'crumb'|'page'..., page:{...}, site:{name}, css:{mw,color}}) → {html, why}
//   strip(html) → 入れた物を全部外した元の HTML（入れる前と1文字も違わないことの照合に使う）
//   ★HTML コメントは使わない（公開の門が止めるため）。印は id="pkz-css"・class="pkz"・id="pkz-ld"
const VOID=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const RE_CSS=/<style id="pkz-css">[\s\S]*?<\/style>\r?\n/,RE_NAV=/<div class="pkz(?: google-anno-skip)?" role="navigation" aria-label="パンくず">[\s\S]*?<\/div>\r?\n/,RE_LD=/<script type="application\/ld\+json" id="pkz-ld">[\s\S]*?<\/script>\r?\n/;
const strip=h=>h.replace(RE_CSS,'').replace(RE_NAV,'').replace(RE_LD,'');
// h1 までのタグをたどり、入れる場所（文字の位置）を返す
function place(h){
 const b=h.search(/<body\b[^>]*>/i);if(b<0)return null;const start=b+h.slice(b).match(/^<body\b[^>]*>/i)[0].length;
 const re=/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(script|style|svg|noscript|template|textarea|iframe|select)\b[^>]*>[\s\S]*?<\/\1\s*>|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;re.lastIndex=start;
 const st=[];const cand=[];let m,h1=null;
 while((m=re.exec(h))){if(!m[3])continue;const t=m[3].toLowerCase(),at=m[4]||'';if(m[2]){let i=st.length-1;while(i>=0&&st[i].t!==t)i--;if(i>=0){const e=st[i];st.length=i;e.end=re.lastIndex;if(e.bar)cand.push(e)}continue}
  if(t==='h1'){h1={i:m.index,st:st.slice()};break}
  if(VOID.has(t)||/\/\s*$/.test(at))continue;
  const c=(at.match(/\b(?:class|id)=["']([^"']*)["']/gi)||[]).join(' ');
  const bar=t==='header'||/data-include=["'][^"']*header/i.test(at)||t==='nav'||(/^(div|section)$/.test(t)&&/["'\s](site-?header|header|head(er)?-?(bar|wrap|inner)?|global-?nav|gnav|g-nav|top-?bar|navbar|topnav|site-?nav|menu-?bar|topmenu)["'\s]/i.test(c));
  st.push({t,i:m.index,bar,inc:/data-include=/i.test(at),d:st.length,c,par:st.slice()})}
 if(!h1)return cand.length?{at:outer(cand,h)[0].end,how:'h1なし・帯の下'}:null;
 // h1 を中に含まない、いちばん外側の帯（header・nav）のうち、最後の物の直後
 const anc=new Set(h1.st);const ok=cand.filter(e=>e.end<=h1.i&&e.par.every(p=>anc.has(p)));
 // 目次（toc）は帯と見ない
 const bars=ok.filter(e=>!/toc|mokuji|目次|breadcrumb/i.test(e.c));
 const H=bars.filter(e=>e.t==='header'||(e.t==='div'&&e.inc));const pick=(H.length?H:bars);if(pick.length){let e=pick[pick.length>1&&H.length?0:pick.length-1];
  // header のすぐ後ろに続く nav・帯は、その下へ
  for(let g=0;g<4;g++){const n=bars.find(x=>x.i>=e.end&&/^\s*(<!--[\s\S]*?-->\s*|<script\b[\s\S]*?<\/script>\s*)*$/.test(h.slice(e.end,x.i)));if(!n)break;e=n}
  return{at:e.end,how:'帯の下'}}
 return{at:h1.i,how:'h1の前'}}
const outer=(c)=>c.filter(e=>!c.some(o=>o!==e&&o.i<e.i&&o.end>=e.end)).sort((a,b)=>a.i-b.i);
function css(c){c=c||{};return'<style id="pkz-css">.pkz.pkz{box-sizing:border-box;clear:both;width:100%;max-width:'+(c.mw?c.mw+'px':'1100px')+';margin:0 auto;padding:2px '+(c.pad==null?16:c.pad)+'px;font-size:13px;line-height:1.6;font-weight:400;text-align:left;color:'+(c.text||'inherit')+';overflow-wrap:anywhere'+(c.more||'')+'}.pkz.pkz a{display:inline-block;padding:8px 2px;color:'+(c.color||'inherit')+';text-decoration:underline;text-underline-offset:3px}.pkz.pkz i{font-style:normal;margin:0 6px}</style>\n'}
const nav=cr=>'<div class="pkz google-anno-skip" role="navigation" aria-label="パンくず">'+cr.map((x,i)=>i<cr.length-1?'<a href="'+esc(x.href||x.url)+'">'+esc(x.name)+'</a><i aria-hidden="true">›</i>':'<span aria-current="page">'+esc(x.name)+'</span>').join('')+'</div>\n';
const jstr=o=>JSON.stringify(o).replace(/</g,'\\u003c');
function ld(o){const g=[];const abs=u=>new URL(u,o.origin).href;
 if(o.crumbLd)g.push({'@type':'BreadcrumbList','@id':abs(o.url)+'#breadcrumb',itemListElement:o.crumbs.map((x,i)=>({'@type':'ListItem',position:i+1,name:x.name,item:i===o.crumbs.length-1?abs(o.url):abs(x.url)}))});
 for(const x of o.graph||[]){const y={...x};if(y['@type']==='WebPage'&&o.crumbLd)y.breadcrumb={'@id':abs(o.url)+'#breadcrumb'};g.push(y)}
 return g.length?'<script type="application/ld+json" id="pkz-ld">'+jstr({'@context':'https://schema.org','@graph':g})+'</script>\n':''}
function inject(h0,o){const h=strip(h0);const he=h.search(/<\/head\s*>/i);if(he<0)return{html:h0,why:'</head> なし'};let ins=[];
 if(o.visible){const p=place(h);if(!p)return{html:h0,why:'入れる場所なし'};if(p.at<he)return{html:h0,why:'場所が head の中'};ins.push([p.at,(h[p.at-1]==='\n'?'':'')+nav(o.crumbs)]);ins.push([he,css(o.css)]);o.how=p.how}
 const L=ld(o);if(L)ins.push([he,L]);if(!ins.length)return{html:h0,why:'入れる物なし'};
 ins.sort((a,b)=>b[0]-a[0]);let r=h;for(const[i,s]of ins)r=r.slice(0,i)+s+r.slice(i);
 if(strip(r)!==h)return{html:h0,why:'外した時に元と違う'};return{html:r,how:o.how}}
// carry：前の版（本番・HEAD）にあって新しい版に無い時に、同じ物を入れ直す（push-files・build.js の後）
function carry(next,prev){try{const S=s=>s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi,'');const c=prev.match(RE_CSS),n=prev.match(RE_NAV),l=prev.match(RE_LD);if(!n&&!l)return next;let r=next;const ins=[];const he=r.search(/<\/head\s*>/i);if(he<0)return next;
 if(n&&!RE_NAV.test(r)&&!/aria-label=["']パンくず|class=["'][^"']*(breadcrumb|pankuzu)/i.test(S(r))){const p=place(r);if(p&&p.at>=he){ins.push([p.at,n[0]]);if(c&&!RE_CSS.test(r))ins.push([he,c[0]])}}
 if(l&&!RE_LD.test(r)){let x=l[0];try{const j=JSON.parse(x.replace(/^<script[^>]*>|<\/script>\n$/g,''));const has=t=>new RegExp('"@type"\\s*:\\s*(\\[[^\\]]*)?"'+t+'"').test(r);const t=(r.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1];j['@graph']=j['@graph'].filter(y=>!has(y['@type']));for(const y of j['@graph'])if(y['@type']==='WebPage'&&t)y.name=t.replace(/&amp;/g,'&').trim();x=j['@graph'].length?'<script type="application/ld+json" id="pkz-ld">'+jstr(j)+'</script>\n':''}catch{x=''}if(x)ins.push([he,x])}
 ins.sort((a,b)=>b[0]-a[0]);for(const[i,s]of ins)r=r.slice(0,i)+s+r.slice(i);return r}catch{return next}}
// fromGit：build.js の最後に呼ぶ。作り直した HTML に、git の HEAD の版のパンくずと構造化データを写す（失敗しても作り直しは止めない）
function fromGit(root,dir){let n=0;try{const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');const g=a=>execFileSync('git',['-c','safe.directory=*','-c','core.quotepath=false',...a],{cwd:root,encoding:'utf8',maxBuffer:1<<28,windowsHide:true,stdio:['ignore','pipe','ignore']});const l=g(['grep','-l','-z','id="pkz-','HEAD','--',dir]).split('\0').filter(Boolean).map(x=>x.replace(/^HEAD:/,'')).filter(x=>/\.html?$/i.test(x));
 for(const r of l){try{const f=path.join(root,r);if(!fs.existsSync(f))continue;const a=fs.readFileSync(f,'utf8');if(a.includes('id="pkz-ld"')&&(RE_NAV.test(a)||/aria-label=["'](パンくず|現在)/.test(a)))continue;const b=carry(a,g(['show','HEAD:'+r]));if(b!==a){fs.writeFileSync(f,b);n++}}catch{}}}catch{}return n}
module.exports={fromGit,inject,strip,place,carry,nav,css,ld,RE_CSS,RE_NAV,RE_LD};
