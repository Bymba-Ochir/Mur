import PetForm from '../../components/PetForm';
import { reportStartsWithSignIn } from '../../lib/reportStart';

export default async function ReportFoundPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  return <PetForm status="found" startsWithSignIn={await reportStartsWithSignIn(searchParams)} />;
}
