import { connection } from 'next/server';
import VetClinicList from '../../components/VetClinicList';

async function minuteOfRequest() {
  await connection();
  return Math.floor(Date.now() / 60_000);
}

/** The server's minute goes along, so opening times are in the page from the start and the cards do not grow later. */
export default async function ClinicsPage() {
  return <VetClinicList serverMinute={await minuteOfRequest()} />;
}
