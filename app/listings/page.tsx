import ListingsPage from './ListingsPage';
import { firstListings, searchString, type PageSearchParams } from '../../lib/firstListings';

/** The first listings travel with the page, so a slow phone sees them before the scripts have loaded. */
export default async function Page({ searchParams }: { searchParams: PageSearchParams }) {
  const query = await searchString(searchParams);
  return <ListingsPage serverQuery={query} first={await firstListings(query)} />;
}
