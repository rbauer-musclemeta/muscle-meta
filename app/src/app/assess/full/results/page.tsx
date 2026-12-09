import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/program';
import { FULL, getFullAssessment } from '@/lib/assess';
import FullResultView from '@/components/FullResultView';

export default async function FullResults() {
  const member = await requireMember();
  const state = await getFullAssessment(member.id);
  if (!state?.result) redirect(FULL.base);
  return <FullResultView result={state.result} />;
}
