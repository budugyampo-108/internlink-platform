import { MessagesInboxView } from '@/components/MessagesInboxView';

export const metadata = { title: 'Messages' };

export default function StudentMessagesPage() {
  return <MessagesInboxView role="STUDENT" />;
}
