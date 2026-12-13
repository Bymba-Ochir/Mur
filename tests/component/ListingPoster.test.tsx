import {describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import ListingPoster from '../../components/poster/ListingPoster';

vi.mock('../../components/poster/PosterMaker',()=>({
  default:({initial}:{initial:unknown})=><output>{JSON.stringify(initial)}</output>,
}));

const pet={
  id:'demo-id',name:'Бамбар',type:'Нохой',status:'lost',district:'Баянзүрх',
  photoURLs:['/public.png'],photoURL:null,resolved:false,
  phone:'99112233',place:'private address',lat:47.94,lng:106.8,reward:120000,
} as const;
const entry={...pet,photoURLs:[...pet.photoURLs]};

describe('ListingPoster',()=>{
  it('opens on demand, forwards public fields only and closes',async()=>{
    render(<ListingPoster pet={entry} english={false}/>);
    const toggle=screen.getByRole('button',{name:'QR кодтой постер хийх'});
    expect(toggle).toHaveAttribute('aria-expanded','false');
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(toggle);
    const output=await screen.findByRole('status');
    expect(JSON.parse(output.textContent!)).toEqual({
      status:'lost',name:'Бамбар',kind:'Нохой',district:'Баянзүрх',feature:'',
      url:window.location.origin+'/pets/demo-id',photo:'/public.png',
    });
    fireEvent.click(screen.getByRole('button',{name:'Постер хаах'}));
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('keeps the tool off resolved listings',()=>{
    render(<ListingPoster pet={{...entry,resolved:true}} english={false}/>);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('supports found notices and a missing photo',async()=>{
    render(<ListingPoster pet={{...entry,status:'found',photoURLs:[]}} english/>);
    fireEvent.click(screen.getByRole('button',{name:'Create QR poster'}));
    const output=await screen.findByRole('status');
    expect(JSON.parse(output.textContent!)).toMatchObject({status:'found',photo:''});
  });
});
