import SittingPage from './SittingPage';
import { nothingPosted } from '../../lib/firstListings';
import { fetchSittingListings } from '../../lib/sittingService';

/** Known before the page is drawn, so the filters do not appear and then vanish. */
export default async function Page() {
  return <SittingPage startsEmpty={await nothingPosted(() => fetchSittingListings().then(result => result.listings))} />;
}
