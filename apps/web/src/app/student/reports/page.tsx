import { ReportsView } from '@/components/workflows/ReportsView';

export const metadata = { title: 'Weekly Progress Reports' };

export default function StudentReportsPage() {
  return <ReportsView role="STUDENT" />;
}
