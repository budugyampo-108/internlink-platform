import { AttendanceView } from '@/components/workflows/AttendanceView';

export const metadata = { title: 'Attendance Management' };

export default function CompanyAttendancePage() {
  return <AttendanceView role="COMPANY" />;
}
