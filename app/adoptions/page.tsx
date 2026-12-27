import AdoptionsPage from './AdoptionsPage';
import { nothingPosted } from '../../lib/firstListings';
import { fetchAdoptions } from '../../lib/adoptionService';

/** Known before the page is drawn, so the filters do not appear and then vanish. */
export default async function Page() {
  return <AdoptionsPage startsEmpty={await nothingPosted(() => fetchAdoptions().then(result => result.adoptions))} />;
}
