import { esc } from './core.js';
const root = `${import.meta.env.BASE_URL}media/`;
const playIcon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 4v16l13-8Z"/></svg>';
const photos = [
 'Eros en San Jose Sabana Sur Barrio Corazón de Jesús',
 'Eros sentado en la acera',
 'Eros comiendo',
 'Eros en su cama',
 'Eros descansando',
 'Eros durante su consulta veterinaria'
];
let current = 0;
let galleryItems = [];
export function renderGallery(cover) {
 galleryItems = [
  ...(cover ? [{type:'image',path:cover.path,label:'Fotografía principal de Eros'}] : []),
  ...photos.map((label,i)=>({type:'image',src:`${root}eros-${i+1}.jpg`,label})),
  ...[1,2].map(i=>({type:'video',src:`${root}eros-video-${i}.mp4`,label:`Video de Eros ${i}`}))
 ];
 current = Math.min(current,galleryItems.length-1);
 return `<section class="eros-gallery" aria-label="Fotografías y videos de Eros"><div class="gallery-heading"><strong>Conocé a Eros</strong><span>${galleryItems.length-2} fotos · 2 videos</span></div><div class="gallery-stage" id="gallery-stage"></div><div class="gallery-navigation"><button type="button" class="text-link" data-gallery-previous>Anterior</button><span id="gallery-counter" role="status" aria-live="polite"></span><button type="button" class="text-link" data-gallery-next>Siguiente</button></div><div class="gallery-thumbs" aria-label="Elegir foto o video">${galleryItems.map((item,i)=>`<button type="button" class="gallery-thumb ${item.type==='video'?'video-thumb':''}" data-gallery-index="${i}" aria-label="${esc(item.label)}">${item.type==='video'?`${playIcon}<span>Video ${i-galleryItems.length+3}</span>`:item.path?'<span>Portada</span>':`<img src="${esc(item.src)}" alt="" width="64" height="64" loading="lazy">`}</button>`).join('')}</div><p class="gallery-hint">Elegí una miniatura. Tocá una foto para ampliarla.</p><dialog class="gallery-dialog" id="gallery-dialog" aria-labelledby="gallery-dialog-title"><button class="dialog-close" type="button" data-gallery-close aria-label="Cerrar galería">×</button><h2 id="gallery-dialog-title"></h2><div id="gallery-expanded"></div></dialog></section>`;
}
export function bindGallery(resolveFile) {
 const stage = document.querySelector('#gallery-stage');
 if (!stage) return;
 const dialog = document.querySelector('#gallery-dialog');
 const media = (item,expanded=false) => item.type==='video'
  ? `<video controls playsinline preload="metadata" aria-label="${esc(item.label)}"><source src="${esc(item.src)}" type="video/mp4">Tu navegador no puede reproducir este video. <a href="${esc(item.src)}">Abrir video</a></video>`
  : `<img ${item.src?`src="${esc(item.src)}"`:''} alt="${esc(item.label)}" ${expanded?'':'width="620" height="420"'}>`;
 async function resolveImage(container,item) {
  if (!item.path) return;
  const img=container.querySelector('img');
  try { const url=await resolveFile(item.path); if(img?.isConnected)img.src=url; }
  catch { if(container.isConnected)container.textContent='Esta fotografía no está disponible en este momento.'; }
 }
 function show(index) {
  stage.querySelector('video')?.pause();
  current=(index+galleryItems.length)%galleryItems.length;
  const item=galleryItems[current];
  stage.innerHTML=item.type==='image'?`<button type="button" class="gallery-expand" aria-label="Ampliar: ${esc(item.label)}">${media(item)}</button>`:media(item);
  document.querySelector('#gallery-counter').textContent=`${current+1} de ${galleryItems.length}`;
  document.querySelectorAll('[data-gallery-index]').forEach((button,i)=>{button.setAttribute('aria-pressed',String(i===current));});
  resolveImage(stage,item);
  stage.querySelector('.gallery-expand')?.addEventListener('click',()=>{
   document.querySelector('#gallery-dialog-title').textContent=item.label;
   const expanded=document.querySelector('#gallery-expanded');expanded.innerHTML=media(item,true);resolveImage(expanded,item);dialog.showModal();
  });
 }
 document.querySelectorAll('[data-gallery-index]').forEach(button=>button.onclick=()=>show(Number(button.dataset.galleryIndex)));
 document.querySelector('[data-gallery-previous]').onclick=()=>show(current-1);
 document.querySelector('[data-gallery-next]').onclick=()=>show(current+1);
 document.querySelector('[data-gallery-close]').onclick=()=>dialog.close();
 show(current);
}
