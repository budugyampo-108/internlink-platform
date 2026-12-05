'use client';

import Link from 'next/link';
import { Box, Card, CardContent, Chip, Container, Stack, Typography } from '@mui/material';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import BusinessRoundedIcon from '@mui/icons-material/BusinessRounded';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Box
      sx={{
        minHeight: 'calc(100vh - 40px)',
        py: { xs: 3, md: 6 },
        background:
          'radial-gradient(900px 420px at 10% -10%, rgba(67,56,202,.18), transparent 60%), radial-gradient(700px 360px at 100% 0%, rgba(13,148,136,.14), transparent 55%), linear-gradient(180deg, #f8fafc 0%, #eef2ff 100%)',
      }}
    >
      <Container maxWidth="lg">
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 3 }}>
          <Link href="/" style={{ textDecoration: 'none', color: 'inherit' }}>
            <Stack direction="row" spacing={1.2} alignItems="center">
              <Box
                aria-hidden
                sx={{
                  width: 38,
                  height: 38,
                  borderRadius: 2.2,
                  background: 'linear-gradient(135deg, #4338ca, #0d9488)',
                  boxShadow: '0 8px 24px rgba(67,56,202,.28)',
                }}
              />
              <Box>
                <Typography fontWeight={800} fontSize={20} lineHeight={1.1} color="#0f172a">
                  InternLink
                </Typography>
                <Typography fontSize={12} color="text.secondary">
                  Student Internship Portal
                </Typography>
              </Box>
            </Stack>
          </Link>
          <Stack direction="row" spacing={1} sx={{ display: { xs: 'none', sm: 'flex' } }}>
            <Chip icon={<SchoolRoundedIcon />} label="Students" variant="outlined" />
            <Chip icon={<BusinessRoundedIcon />} label="Organizations (HR)" variant="outlined" />
          </Stack>
        </Stack>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1.05fr .95fr' },
            gap: 3,
            alignItems: 'stretch',
          }}
        >
          <Card
            elevation={0}
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 4,
              overflow: 'hidden',
              background: 'linear-gradient(180deg, #ffffff 0%, #fbfdff 100%)',
            }}
          >
            <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
              <Typography variant="overline" color="primary" fontWeight={700} letterSpacing={1.2}>
                Pentecost University
              </Typography>
              <Typography variant="h4" fontWeight={800} color="#0f172a" sx={{ mt: 0.5, mb: 1, fontSize: { xs: 28, sm: 34 } }}>
                {title}
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 3, maxWidth: 560 }}>
                {subtitle}
              </Typography>
              {children}
              {footer ? <Box sx={{ mt: 2.5 }}>{footer}</Box> : null}
            </CardContent>
          </Card>

          <Card
            elevation={0}
            sx={{
              border: '1px solid',
              borderColor: 'rgba(99,102,241,.18)',
              borderRadius: 4,
              background:
                'linear-gradient(160deg, #0f172a 0%, #1e1b4b 45%, #312e81 100%)',
              color: '#fff',
              display: { xs: 'none', md: 'flex' },
            }}
          >
            <CardContent sx={{ p: 4, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%' }}>
              <Box>
                <Typography variant="overline" sx={{ color: '#c7d2fe', letterSpacing: 1.2 }}>
                  One portal, two roles
                </Typography>
                <Typography variant="h5" fontWeight={800} sx={{ mt: 1, mb: 2 }}>
                  Manage internships from application to evaluation.
                </Typography>
                <Stack spacing={1.5}>
                  {[
                    ['Students', 'Discover organizations, apply, track status, submit weekly reports and manage documents.'],
                    ['Organizations (HR)', 'Publish opportunities, review applicants, manage interns and complete evaluations.'],
                    ['Secure access', 'Role-based access, protected sessions, and a safe password recovery flow.'],
                  ].map(([h, d]) => (
                    <Box key={h} sx={{ p: 1.5, borderRadius: 2.5, bgcolor: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.1)' }}>
                      <Typography fontWeight={700} sx={{ mb: 0.25 }}>{h}</Typography>
                      <Typography fontSize={14} sx={{ color: '#cbd5e1' }}>{d}</Typography>
                    </Box>
                  ))}
                </Stack>
              </Box>
              <Typography fontSize={12} sx={{ color: '#a5b4fc', mt: 3 }}>
                Official academic procedures remain supported, with no university administrator dashboard.
              </Typography>
            </CardContent>
          </Card>
        </Box>
      </Container>
    </Box>
  );
}
