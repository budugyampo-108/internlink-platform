import { MessagesInboxView } from '@/components/MessagesInboxView';

export const metadata = { title: 'Messages' };

export default function CompanyMessagesPage() {
  return <MessagesInboxView role="COMPANY" />;
}
