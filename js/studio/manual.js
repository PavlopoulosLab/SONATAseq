'use strict';
// In-app manual.
(()=>{
const docs=SS_DOCS;
const dialog=$('manual'),article=$('manualArticle'),nav=$('manualNav'),search=$('manualSearch');
let current=0,filtered=[],tokens=[];
const pad=n=>String(n+1).padStart(2,'0');
function highlight(){
 if(!tokens.length)return;
 const walker=document.createTreeWalker(article,NodeFilter.SHOW_TEXT),nodes=[];
 while(walker.nextNode())if(!walker.currentNode.parentElement.closest('button,pre'))nodes.push(walker.currentNode);
 const re=new RegExp('('+tokens.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','gi');
 for(let n of nodes){let a=n.nodeValue.split(re);if(a.length>1)n.replaceWith(...a.map((s,i)=>{if(!(i%2))return document.createTextNode(s);let m=document.createElement('mark');m.textContent=s;return m}))}
}
function select(i,show=true){
 current=i;
 if(show)dialog.classList.remove('showList');
 for(let btn of nav.querySelectorAll('button')){if(+btn.dataset.id===i)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current')}
 let k=filtered.indexOf(i);
 $('manualPrev').disabled=k<=0;$('manualNext').disabled=k<0||k===filtered.length-1;
 $('manualGo').hidden=i<0;
 if(i<0){article.innerHTML='<h2>No matches</h2><p>Try a shorter phrase such as “gaps”, “reggae” or “FFT”.</p>';$('manualPlace').textContent='';return}
 let t=docs[i];$('manualPlace').textContent=(k+1)+' of '+filtered.length;
 article.innerHTML='<div class="sub">'+t.group+' &nbsp; / &nbsp; '+pad(i)+'</div><h2>'+t.title+'</h2>'+t.html;
 $('manualGo').textContent='Open '+t.destination;
 article.querySelectorAll('pre').forEach(el=>{
 let btn=document.createElement('button');btn.textContent='Copy example';el.after(btn);
 btn.onclick=async()=>{try{await navigator.clipboard.writeText(el.textContent);btn.textContent='Copied'}catch{let r=document.createRange();r.selectNodeContents(el);let s=window.getSelection();s.removeAllRanges();s.addRange(r);btn.textContent='Selected · use Copy'}}
 });
 if(i===0)article.insertAdjacentHTML('beforeend','<div class="row"><button data-read="1">For musicians</button><button data-read="11">For scientists</button><button data-read="17">Troubleshooting</button></div>');
 highlight();article.scrollTop=0;
 let active=nav.querySelector('[aria-current]');if(active)active.scrollIntoView({block:'nearest'});
}
function list(request,show){
 tokens=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean).slice(0,12);
 filtered=docs.map((d,i)=>i).filter(i=>tokens.every(x=>docs[i].index.includes(x)));
 if(tokens.length)filtered.sort((a,b)=>tokens.reduce((n,x)=>n+Number(docs[b].title.toLowerCase().includes(x))-Number(docs[a].title.toLowerCase().includes(x)),0));
 nav.innerHTML='<div id="manualCount" role="status">'+filtered.length+(filtered.length===1?' topic':' topics')+'</div>'+filtered.map(i=>'<button data-id="'+i+'"><span>'+pad(i)+'</span>'+docs[i].title+'</button>').join('');
 if(!filtered.length)nav.insertAdjacentHTML('beforeend','<p>No results. Try one word.</p>');
 select(filtered.includes(request)?request:(filtered[0]??-1),show)
}
function open(i=0){
 if($('studyBox').open)return;
 search.value='';if(!dialog.open)dialog.showModal();list(i,true);$('manualClose').focus({preventScroll:true})
}
search.oninput=()=>{list(-1,false);dialog.classList.add('showList')};
search.onkeydown=e=>{if(e.key==='Enter'&&current>=0){e.preventDefault();select(current);article.focus()}};
nav.onclick=e=>{let b=e.target.closest('button');if(b){select(+b.dataset.id);article.focus()}};
article.onclick=e=>{if(e.target.dataset.read)open(+e.target.dataset.read)};
$('manualClose').onclick=()=>dialog.close();
$('manualPrev').onclick=()=>select(filtered[filtered.indexOf(current)-1]);
$('manualNext').onclick=()=>select(filtered[filtered.indexOf(current)+1]);
$('manualMenu').onclick=()=>dialog.classList.toggle('showList');
$('manualGo').onclick=()=>{
 let d=docs[current];dialog.close();
 if(d.tab>=0)tab(d.tab,true);
 if(['library','importer'].includes(d.target))openSource(d.target);
 if(['notes','piano'].includes(d.target)&&view!=='music')setView('music',false);
 if(d.target==='notes')showStage('score');
 if(d.target==='piano')showPiano(true);
 let el=document.querySelector(d.selector);
 for(let up=el;up;up=up.parentElement)if(up.tagName==='DETAILS')up.open=true;
 if(el)el.scrollIntoView({block:d.tab<0?'nearest':'start'})
};
dialog.onkeydown=e=>e.stopPropagation();
window.addEventListener('keydown',e=>{if(e.key==='?'&&!e.ctrlKey&&!e.metaKey&&!dialog.open&&!$('studyBox').open&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();open()}});
$('helpLaunch').onclick=()=>open();
// The ? of a section stands beside its heading. A section with several cards has one at each card that has a topic of its own.
const heads=[[0,7],[1,8],[2,9],[4,12],[5,6],[6,32],[8,13],[9,20],[10,29],[11,37],[12,33],[13,35],[14,39],[15,2],[16,34],[17,25],[18,34],[19,4],[20,27],[21,38],[22,13],[23,10],[24,14],[26,16],[27,21],[28,16],[29,24]],
 cards=[['#importer summary',3],['#p3 section:nth-child(1) h4',30],['#p3 section:nth-child(2) h4',10],['#p4 section:nth-child(2) h4',11],['#p5 section:nth-child(2) h4',22],['#p25 section:nth-child(1) h4',15],['#p25 section:nth-child(2) h4',28]];
function helpButton(i){let btn=document.createElement('button');btn.className='helpTopic';btn.textContent='?';btn.title='Help: '+docs[i].title;btn.setAttribute('aria-label','Help for '+docs[i].title);btn.onclick=()=>open(i);return btn}
for(let [i,topic] of heads)tabButtons[i].after(helpButton(topic));
for(let [selector,topic] of cards)document.querySelector(selector).prepend(helpButton(topic));
$('lookOpen').after(helpButton(19));
$('enlarge').after(helpButton(25));
$('takeClear').after(helpButton(31));
})();
