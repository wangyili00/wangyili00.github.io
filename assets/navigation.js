'use strict';
(() => {
 const nav=document.querySelector('.greedy-nav');
 const visible=nav.querySelector('.visible-links');
 const hidden=nav.querySelector('.hidden-links');
 const button=nav.querySelector('button');
 function close(){hidden.classList.add('hidden');button.setAttribute('aria-expanded','false');button.classList.remove('close');}
 function arrange(){
  while(hidden.firstElementChild)visible.appendChild(hidden.firstElementChild);
  close();button.classList.add('hidden');
  if(visible.scrollWidth>nav.clientWidth){
   button.classList.remove('hidden');
   while(visible.children.length>1&&visible.scrollWidth>nav.clientWidth-button.offsetWidth-15)hidden.prepend(visible.lastElementChild);
  }
 }
 button.addEventListener('click',()=>{const show=hidden.classList.contains('hidden');hidden.classList.toggle('hidden',!show);button.classList.toggle('close',show);button.setAttribute('aria-expanded',String(show));});
 hidden.addEventListener('click',e=>{if(e.target.closest('a'))close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 document.addEventListener('click',e=>{if(!nav.contains(e.target))close();});
 window.addEventListener('resize',arrange);
 arrange();

 const language=document.querySelector('.language-switch');
 const destination=language.getAttribute('href');
 const anchors=[...document.querySelectorAll('.page__content h1[id], .topic-heading[id], .paper-box[id], .research-example[id]')];
 function updateLanguageLink(){
  // Carry a deep link across translations and follow manual scrolling too.
  const target=document.getElementById(location.hash.slice(1));
  let anchor='';
  const top=nav.getBoundingClientRect().bottom;
  if(target && Math.abs(target.getBoundingClientRect().top-top)<75){
   anchor=location.hash;
  } else if(window.scrollY>80) {
   const current=anchors.filter(el=>el.getBoundingClientRect().top<=top+65).pop();
   if(current)anchor='#'+current.id;
  }
  language.setAttribute('href',destination+(location.protocol==='file:'?'index.html':'')+anchor);
 }
 language.addEventListener('click',updateLanguageLink);
 language.addEventListener('focus',updateLanguageLink);
 language.addEventListener('pointerenter',updateLanguageLink);
 window.addEventListener('hashchange',updateLanguageLink);
 updateLanguageLink();
})();
