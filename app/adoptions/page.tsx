import AdoptionsPage from './AdoptionsPage';
import { nothingPosted, searchString, type PageSearchParams } from '../../lib/firstListings';
import { parseListingFilters } from '../../lib/listingFilters';
import { fetchAdoptions } from '../../lib/adoptionService';

/** Known before the page is drawn, so the filters and the empty message do not appear and then change. */
export default async function Page({ searchParams }: { searchParams: PageSearchParams }) {
  const query = await searchString(searchParams);
  const { type, gender, district, search } = parseListingFilters(query);
  const startsEmpty = await nothingPosted(() => fetchAdoptions({
    type: type || undefined, gender: gender || undefined, district: district || undefined, search: search || undefined,
  }).then(result => result.adoptions));
  return <AdoptionsPage startsEmpty={startsEmpty} startQuery={query} />;
}
