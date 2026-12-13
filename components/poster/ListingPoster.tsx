'use client';
import dynamic from 'next/dynamic';
import {useId,useState} from 'react';
import {QrCode} from 'lucide-react';
import Button from '../ui/Button';
import type {Pet} from '../../lib/types';

const PosterMaker=dynamic(()=>import('./PosterMaker'),{ssr:false});
type Summary=Pick<Pet,'name'|'id'|'status'|'district'|'type'|'photoURL'|'photoURLs'|'resolved'>;

export default function ListingPoster({pet,english}:{pet:Summary;english:boolean}){
  const [open,setOpen]=useState(false);
  const id=useId();
  if(pet.resolved)return null;
  return <div style={{marginBlock:16}}>
    <Button variant="secondary" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>
      <QrCode size={18} aria-hidden />
      {english?(open?'Close poster':'Create QR poster'):(open?'Постер хаах':'QR кодтой постер хийх')}
    </Button>
    <div id={id} hidden={!open} style={{marginTop:14}}>
      {open&&<PosterMaker key={pet.id} english={english} initial={{
        name:pet.name,kind:pet.type,status:pet.status,district:pet.district,feature:'',
        photo:pet.photoURLs[0]||pet.photoURL||'',
        url:new URL('/pets/'+encodeURIComponent(pet.id),window.location.origin).href
      }}/>}
    </div>
  </div>
}
