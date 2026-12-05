import { AttendanceView } from '@/components/workflows/AttendanceView';

export const metadata = { title: 'Attendance' };

export default function StudentAttendancePage() {
  return <AttendanceView role="STUDENT" />;
}
