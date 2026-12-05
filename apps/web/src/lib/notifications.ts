import { prisma } from './db';

type NotifyInput = {
  userId: string;
  type: string;
  title: string;
  body: string;
  link?: string;
};

export async function createNotification(input: NotifyInput) {
  return prisma.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link ?? '',
    },
  });
}

export async function notifyCompanyMembers(companyId: string, input: Omit<NotifyInput, 'userId'>) {
  const members = await prisma.companyMember.findMany({
    where: { companyId },
    select: { userId: true },
  });
  if (!members.length) return;
  await prisma.notification.createMany({
    data: members.map((m) => ({
      userId: m.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link ?? '',
    })),
  });
}

export async function notifyAllStudents(input: Omit<NotifyInput, 'userId'>) {
  const students = await prisma.user.findMany({
    where: { role: 'STUDENT', isActive: true },
    select: { id: true },
  });
  if (!students.length) return;
  await prisma.notification.createMany({
    data: students.map((st) => ({
      userId: st.id,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link ?? '',
    })),
  });
}
