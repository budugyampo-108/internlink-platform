import { ApplicationList } from '@/components/ApplicationList';

export const metadata = { title: 'Manage Applications' };

export default function CompanyApplicationsPage() {
  return <ApplicationList role="COMPANY" />;
}
