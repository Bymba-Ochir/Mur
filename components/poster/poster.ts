import qrcode from 'qrcode-generator';

export type Entry = {
  status:'lost'|'found'; name:string; kind:string; district:string; feature:string; url:string; photo:string;
};
export type Layout = 'post'|'story'|'paper';
export const sizes = { post:[1080,1350], story:[1080,1920], paper:[2480,3508] } as const;
export const site='https://mur-chi.vercel.app';
export function publicLink(value:string, base=site) {
  try {
    const address = new URL(value);
    if(address.origin!==base || address.username || address.password ||
       !/^\/pets\/[\w-]{1,80}\/?$/.test(address.pathname)) return '';
    return address.origin+address.pathname.replace(/\/$/,'');
  } catch {return '';}
}
export const tidy=(s:string)=>s.replace(/[\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim();
export function title(p:Entry) {
  const type = p.kind==='Бусад'?'Амьтан':p.kind;
  return type+(p.status==='lost'?' төөрлөө':' олдлоо');
}
export function caption(p:Entry,sample:boolean) {
  const intro=[tidy(p.name),tidy(p.feature)].filter(Boolean).join(' · ');
  return [sample?'ЖИШЭЭ ЗАР':'',title(p)+'!',intro,tidy(p.district),
    p.status==='lost'?'Харсан бол МӨР дээрх “Би харсан” товчийг дарж, хаана харснаа мэдэгдээрэй.':'Эзнийг нь таньдаг бол энэ зарыг дамжуулаарай.',
    p.url].filter(Boolean).join('\n');
}
export function drawPoster(c:HTMLCanvasElement,p:Entry,layout:Layout,image:HTMLImageElement|null,
    mark:HTMLImageElement|null,sample:boolean,position:number,zoom:number) {
  const [w,h]=sizes[layout], H=h*1080/w, paper=layout==='paper', story=layout==='story';
  if(c.width!==w)c.width=w;
  if(c.height!==h)c.height=h;
  const ctx=c.getContext('2d')!;
  const ink='#211a40', purple='#5336d8', gold='#ffdb70', white='#ffffff';
  const top=story?217:paper?78:48;
  const bottom=H-(story?307:paper?80:42);
  const photoTop=top+240, photoBottom=bottom-328;
  ctx.save();ctx.setTransform(w/1080,0,0,w/1080,0,0);
  function box(x:number,y:number,width:number,height:number,r:number,color:string){
    ctx.beginPath();ctx.roundRect(x,y,width,height,r);ctx.fillStyle=color;ctx.fill();
  }
  function line(value:string,x:number,y:number,size:number,width:number,color:string,weight=700){
    const fonts='"Segoe UI",Arial,sans-serif';
    ctx.fillStyle=color;
    ctx.font=weight+' '+size+'px '+fonts;
    const length=ctx.measureText(value).width;
    if(length>width)ctx.font=weight+' '+Math.max(28,Math.floor(size*width/length))+'px '+fonts;
    ctx.fillText(value,x,y,width);
  }
  const soft=story?'#ede9ff':'#f5f2ff';
  box(0,0,1080,H,0,soft);
  if(story){
    ctx.strokeStyle='#e1dbff';ctx.lineWidth=34;
    for(const r of [236,308,380]){ctx.beginPath();ctx.arc(1002,-80,r,0,Math.PI*2);ctx.stroke();}
  }
  box(0,photoBottom-188,1080,H-photoBottom+188,0,purple);
  if(story){
    ctx.save();ctx.globalAlpha=.13;ctx.setLineDash([3,29]);ctx.strokeStyle=white;ctx.lineWidth=10;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(-36,H-120);ctx.bezierCurveTo(408,H-412,488,H+130,1150,H-238);ctx.stroke();ctx.restore();
  }
  if(mark)ctx.drawImage(mark,51,top,76,76);
  line('МӨР',138,top+61,64,182,'#382774',900);
  if(sample){
    box(742,top+4,283,60,30,'#ffdf87');
    line('ЖИШЭЭ ЗАР',782,top+47,34,202,ink,800);
  }else if(p.url)line(new URL(p.url).hostname,664,top+49,36,358,'#554c76');
  line(title(p)+'!',51,top+194,124,978,ink,900);
  const x=46,y=photoTop,bw=988,bh=photoBottom-y;
  ctx.save();ctx.beginPath();ctx.roundRect(x,y,bw,bh,47);ctx.clip();
  box(x,y,bw,bh,0,'#dcd4fc');
  if(image){
    const scale=Math.max(bw/image.naturalWidth,bh/image.naturalHeight)*zoom;
    const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
    const shift=(position+100)/200;
    ctx.drawImage(image,x+(bw-iw)*(iw-bw>ih-bh?shift:.5),y+(bh-ih)*(iw-bw>ih-bh?.5:shift),iw,ih);
  }else{
    if(mark)ctx.drawImage(mark,442,y+bh*.32,196,196);
  }
  const gradient=ctx.createLinearGradient(0,photoBottom-274,0,photoBottom);
  gradient.addColorStop(0,'rgba(23,12,43,0)');gradient.addColorStop(1,'rgba(18,10,37,.89)');
  ctx.fillStyle=gradient;ctx.fillRect(x,photoBottom-274,bw,274);
  line(tidy(p.name),88,photoBottom-(tidy(p.feature)?103:53),83,898,white,800);
  line(tidy(p.feature),91,photoBottom-43,45,897,white,600);
  ctx.restore();
  const by=photoBottom+38;
  ctx.save();ctx.translate(74,by+39);ctx.strokeStyle=gold;ctx.lineWidth=6;
  ctx.beginPath();ctx.moveTo(0,28);ctx.bezierCurveTo(-8,18,-24,2,-24,-8);
  ctx.arc(0,-8,24,Math.PI,Math.PI*2);ctx.bezierCurveTo(24,2,8,18,0,28);ctx.stroke();
  ctx.beginPath();ctx.arc(0,-8,8,0,Math.PI*2);ctx.stroke();ctx.restore();
  line(tidy(p.district)||'МӨР',120,by+55,52,588,gold,800);
  const lost=p.status==='lost';
  line(lost?'Харсан бол QR уншуулж':'Эзнийг нь таних уу?',51,by+141,46,662,white);
  line(lost?'“Би харсан” дээр дараарай.':'Зарыг дамжуулаарай.',51,by+205,46,666,white);
  line(sample?'Жишээ  /  Зарын жагсаалт':p.url?new URL(p.url).hostname:'Зарын холбоос оруулна уу',53,by+272,35,658,'#e5dfff',600);
  box(744,by,288,288,30,white);
  if(p.url){
    // Draw on physical pixel boundaries with a four-module white quiet zone.
    const qr=qrcode(0,'M');qr.addData(p.url);qr.make();
    const count=qr.getModuleCount(),ratio=w/1080,step=Math.floor(288*ratio/(count+8));
    const left=Math.round(888*ratio-count*step/2),up=Math.round((by+144)*ratio-count*step/2);
    ctx.resetTransform();ctx.fillStyle=ink;
    for(let j=0;j<count;j++)for(let i=0;i<count;i++)if(qr.isDark(j,i))ctx.fillRect(left+i*step,up+j*step,step,step);
  }else if(mark)ctx.drawImage(mark,799,by+55,178,178);
  ctx.restore();
}
