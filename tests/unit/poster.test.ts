import {describe,it,expect} from 'vitest';
import {publicLink,site,caption,type Entry} from '../../components/poster/poster';

const p:Entry={name:'Бамбар',kind:'Нохой',status:'lost',photo:'',feature:'',district:'Баянзүрх',url:site+'/pets/abc-123'};
describe('public poster',()=>{
  it('keeps just the permalink',()=>{
    expect(publicLink(p.url+'/?returnTo=/admin&token=abc#private')).toBe(p.url);
    expect(publicLink('http://localhost:3000/pets/test','http://localhost:3000')).toBe('http://localhost:3000/pets/test');
  });
  it('rejects other origins, private routes and credentials',()=>{
    for(const link of ['','javascript:alert(1)',site+'/my-pets/id',site+'.example.org/pets/id','https://user@mur-chi.vercel.app/pets/id',site+'/pets/123/edit'])expect(publicLink(link)).toBe('');
  });
  it('uses the correct action, sample status and public fields',()=>{
    const full={...p,phone:'99112233',place:'secret address',reward:54000,lat:47.51234};
    const msg=caption(full,false);
    expect(msg).toContain('Би харсан');
    expect(msg).toContain(p.url);
    expect(msg).not.toMatch(/99112233|secret address|54000|47\.51234|ЖИШЭЭ/);
    const found=caption({...full,status:'found'},true);
    expect(found).toContain('ЖИШЭЭ ЗАР');
    expect(found).toContain('Нохой олдлоо');
    expect(found).not.toContain('Би харсан');
  });
});
