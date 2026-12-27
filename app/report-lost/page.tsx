import PetForm from '../../components/PetForm';
import { reportStartsWithSignIn } from '../../lib/reportStart';

export default async function ReportLostPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  return <PetForm status="lost" startsWithSignIn={await reportStartsWithSignIn(searchParams)} />;
}
