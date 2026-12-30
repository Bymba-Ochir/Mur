import SittingPage from './SittingPage';
import { latestListings, nothingPosted } from '../../lib/firstListings';
import { fetchSittingListings } from '../../lib/sittingService';

/** Known before the page is drawn, so the filters do not appear and then vanish. */
export default async function Page() {
  const [startsEmpty, latest] = await Promise.all([nothingPosted(() => fetchSittingListings().then(result => result.listings)), latestListings()]);
  return <SittingPage startsEmpty={startsEmpty} latest={startsEmpty ? latest : []} />;
}
