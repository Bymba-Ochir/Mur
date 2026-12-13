'use client';
import {useEffect,useRef,useState} from 'react';
import {Camera,Check,Copy,Download,ImageIcon,LockKeyhole,Printer,Smartphone,RotateCcw,Link2,ArrowUpRight} from 'lucide-react';
import {caption,drawPoster,publicLink,site,sizes,type Entry,type Layout} from './poster';
import css from './PosterMaker.module.css';

type Props={initial:Entry;demoPhoto?:string;logo?:string;english?:boolean};
function usePhoto(src:string){
  const [result,setResult]=useState<{src:string;image:HTMLImageElement|null}>();
  useEffect(()=>{
    if(!src)return;
    const im=new Image();
    if(/^https?:/.test(src)) im.crossOrigin='anonymous';
    im.referrerPolicy='no-referrer';
    im.onload=()=>setResult({src,image:im});
    im.onerror=()=>setResult({src,image:null});
    im.src=src;
    return ()=>{im.onload=null;im.onerror=null};
  },[src]);
  return result?.src===src?result.image:undefined;
}
export default function PosterMaker({initial,demoPhoto,logo='/icon.svg',english=false}:Props){
  const l=(mn:string,en:string)=>english?en:mn;
  const [item,setItem]=useState(initial);
  const [format,setFormat]=useState<Layout>('post');
  const [pos,pan]=useState(0), [zoom,resize]=useState(1);
  const [file,setFile]=useState(''),[notice,say]=useState(''),[problem,warn]=useState('');
  const [fallback,setFallback]=useState(false);
  const [busy,setBusy]=useState(false);
  const demo=!!demoPhoto&&!file;
  const src=file || demoPhoto || initial.photo;
  const image=usePhoto(src),mark=usePhoto(logo);
  const canvas=useRef<HTMLCanvasElement>(null);
  const photoInput=useRef<HTMLInputElement>(null);
  useEffect(()=>()=>{if(file)URL.revokeObjectURL(file)},[file]);
  const url=demo?site+'/listings':publicLink(item.url,demoPhoto?site:new URL(initial.url).origin);
  const ready=!!url&&!!image&&!!mark&&!busy;
  const info=caption({...item,url},demo);
  useEffect(()=>{
    if(canvas.current)drawPoster(canvas.current,{...item,url},format,image||null,mark||null,demo,pos,zoom);
  },[item,url,format,image,mark,demo,pos,zoom]);
  function clear(){say('');setFallback(false)}
  function field<K extends keyof Entry>(key:K,value:Entry[K]){
    clear();setItem(old=>({...old,[key]:value}));
  }
  function upload(f:File|undefined){
    if(!f)return;
    clear();
    if(!['image/jpeg','image/webp','image/png'].includes(f.type)||f.size>15*1024*1024){
      warn(l('15 МБ хүртэлх JPG, PNG эсвэл WebP зураг сонгоорой.','Choose JPG, PNG or WebP up to 15 MB.'));return;
    }
    warn('');pan(0);resize(1);
    if(demo)setItem(old=>({...old,name:old.name===initial.name?'':old.name,feature:old.feature===initial.feature?'':old.feature,district:old.district===initial.district?'':old.district}));
    setFile(URL.createObjectURL(f));
  }
  async function copy(){
    if(!ready)return;
    clear();
    try{await navigator.clipboard.writeText(info);say(l('Зарын бичвэр, холбоосыг хууллаа.','Caption copied.'))}
    catch{setFallback(true)}
  }
  function download(){
    if(!ready||!canvas.current)return;
    clear();setBusy(true);
    const fail=()=>{setBusy(false);say(l('Татаж чадсангүй. Өөр зураг сонгоно уу.','Export failed. Try a different photo.'))};
    try{
      canvas.current.toBlob(blob=>{
        if(!blob){fail();return}
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob);
        a.download='MUR-'+(demo?'sample-':'')+item.status+'-'+format+'.png';
        document.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        setBusy(false);say(l('Зураг бэлэн. Түгээхдээ зарын холбоосыг хамт оруулаарай.','Poster ready. Include the listing link when sharing.'));
      },'image/png');
    }catch{fail()}
  }
  const fields=(k:'name'|'district'|'feature',label:string,placeholder:string,len:number)=>
    <label>{label}<input value={item[k]} onChange={e=>field(k,e.target.value)} maxLength={len} placeholder={placeholder} /></label>;
  return <div className={css.editor}>
    <div className={css.options}>
      <div className={css.row}><h2>{l('Зарын постер','Listing poster')}</h2>
      <button className={css.reset} type="button" title={l('Анхны төлөв','Reset')} aria-label={l('Анхны төлөв','Reset')} onClick={()=>{setItem(initial);setFile('');pan(0);resize(1);clear();warn('');setFormat('post')}}><RotateCcw size={17}/></button></div>
      <p>{l('Зураг, QR кодтой постероо бэлдээрэй.','Create a Mongolian poster with a photo and QR code.')}</p>
      {demoPhoto&&<div className={css.toggle}>{(['lost','found'] as const).map(s=><button type="button" key={s} aria-pressed={item.status===s} onClick={()=>field('status',s)}>{s==='lost'?'Амьтан алдсан':'Амьтан олсон'}</button>)}</div>}
      <div className={css.two}>
        {fields('name',l('Амьтны нэр','Pet name'),l('Нэргүй байж болно','Optional'),22)}
        <label>{l('Төрөл','Type')}<select disabled={!demoPhoto} value={item.kind} onChange={e=>field('kind',e.target.value)}>{['Нохой','Муур','Бусад'].map(v=><option key={v}>{v}</option>)}</select></label>
      </div>
      {fields('district',l('Хаана','Area'),l('Дүүрэг, ойролцоох газар','District or landmark'),28)}
      {fields('feature',l('Таних тэмдэг','Distinctive feature'),l('Жишээ нь улаан хүзүүвчтэй','e.g. a red collar'),38)}
      {demoPhoto&&<label><span className={css.inline}><Link2 size={15}/> МӨР дээрх зарын холбоос</span>
        <input type="url" value={item.url} onChange={e=>field('url',e.target.value)} placeholder="https://mur-chi.vercel.app/pets/…" />
      </label>}
      <input ref={photoInput} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={e=>{upload(e.target.files?.[0]);e.target.value=''}}/>
      <button className={css.upload} type="button" onClick={()=>photoInput.current?.click()}><Camera size={19}/>{demo? 'Өөрийн зураг оруулах':l('Зураг сонгох','Choose photo')}</button>
      {problem&&<p role="alert">{problem}</p>}
      {(!src||image===null)&&<p role="alert">{l('Постерт ашиглах зураг сонгоно уу.','Please choose a photo for this poster.')}</p>}
      {image&&(!demo||file)&&<div className={css.two}>
        <label>{l('Томруулах','Zoom')}<input type="range" min={1} max={2.5} step=".05" value={zoom} onChange={e=>resize(+e.target.value)}/></label>
        <label>{l('Байрлал','Position')}<input type="range" min={-100} max={100} value={pos} onChange={e=>pan(+e.target.value)}/></label>
      </div>}
      <p className={css.foot}><LockKeyhole size={16}/>{l('Энд сонгосон зураг таны төхөөрөмж дээр боловсруулагдана. Хаяг, утсаа бичихээс зайлсхийгээрэй.','Photos are processed on this device. Omit phone numbers and exact addresses.')}</p>
    </div>
    <div className={css.preview}>
      <div className={css.tabs}>
       {(['post','story','paper'] as const).map((f,i)=>{
         const Icon=[ImageIcon,Smartphone,Printer][i];
         return <button key={f} type="button" aria-pressed={format===f} onClick={()=>{setFormat(f);clear()}}><Icon size={16}/>{[l('Пост','Post'),'Story','A4'][i]}</button>
       })}
      </div>
      <div className={css.art}><canvas ref={canvas} width={1080} height={1350} aria-label={info} role="img"/></div>
      <div className={css.meta}>{sizes[format].join(' × ')} px &nbsp; · &nbsp; PNG {demo?' · Жишээ':''}</div>
      {demo?<p>Жишээ QR нь <a href={site+'/listings'} target="_blank" rel="noopener noreferrer">зарын жагсаалт <ArrowUpRight size={13}/></a> нээнэ. Өөрийн зургийг сонгоод зарын холбоосоо оруулаарай.</p>
        :!url?<p role="alert">{l('МӨР дээрх зарын /pets/ холбоосыг оруулна уу.','Use a MUR /pets/ listing URL.')}</p>
        :<p>{l('QR код энэ зарыг нээнэ.','QR opens this listing.')} <a href={url} target="_blank" rel="noopener noreferrer">{l('Зарыг шалгах','Check listing')} <ArrowUpRight size={13}/></a></p>}
      <div className={css.actions}>
        <button type="button" className={css.primary} disabled={!ready} onClick={download}><Download size={19}/>{l('Зураг татах','Save PNG')}</button>
        <button type="button" disabled={!ready} onClick={copy}>{notice.startsWith('Зарын бичвэр')?<Check size={18}/>:<Copy size={18}/>}{l('Текст хуулах','Copy text')}</button>
      </div>
      {fallback&&<textarea aria-label={l('Зарын текст','Caption')} readOnly rows={6} value={info} onFocus={e=>e.target.select()}/>}
      <p role="status">{notice}</p>
    </div>
  </div>
}
