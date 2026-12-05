import { EvaluationsView } from '@/components/workflows/EvaluationsView';

export const metadata = { title: 'Evaluation Report' };

export default function StudentEvaluationsPage() {
  return <EvaluationsView role="STUDENT" />;
}
