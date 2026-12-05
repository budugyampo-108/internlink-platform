'use client';
import { useEffect, useState } from 'react';
import { GHANA_REGIONS } from '@internlink/shared';
import { api, ApiError } from '@/lib/client';

type UserProfile = {
  fullName: string;
  email: string;
  student: {
    studentIdNo: string | null;
    institution: string;
    program: string;
    department: string;
    level: number;
    bio: string;
    skills: string[];
    preferredIndustry: string;
    preferredLocation: string;
    portfolioUrl: string | null;
    phone: string | null;
    photoUrl: string | null;
  } | null;
};

export default function StudentProfilePage() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [studentIdNo, setStudentIdNo] = useState('');
  const [institution, setInstitution] = useState('Pentecost University');
  const [program, setProgram] = useState('');
  const [department, setDepartment] = useState('');
  const [level, setLevel] = useState(300);
  const [phone, setPhone] = useState('');
  const [preferredIndustry, setPreferredIndustry] = useState('');
  const [preferredLocation, setPreferredLocation] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [bio, setBio] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  useEffect(() => {
    api<{ user: UserProfile }>('/api/student/profile')
      .then((r) => {
        setEmail(r.user.email);
        setFullName(r.user.fullName);
        if (r.user.student) {
          const s = r.user.student;
          setStudentIdNo(s.studentIdNo ?? '');
          setInstitution(s.institution || 'Pentecost University');
          setProgram(s.program || '');
          setDepartment(s.department || '');
          setLevel(s.level || 300);
          setPhone(s.phone ?? '');
          setPreferredIndustry(s.preferredIndustry || '');
          setPreferredLocation(s.preferredLocation || '');
          setSkillsText((s.skills || []).join(', '));
          setBio(s.bio || '');
          setPortfolioUrl(s.portfolioUrl ?? '');
          setPhotoUrl(s.photoUrl ?? '');
        }
      })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function uploadPhoto(file: File) {
    if (file.size > 4 * 1024 * 1024) {
      setErr('Profile photograph must be under 4 MB');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const form = new FormData();
      form.set('file', file);
      form.set('kind', 'PROFILE_PHOTO');
      const res = await api<{ document: { downloadUrl: string } }>('/api/uploads', { method: 'POST', form });
      setPhotoUrl(res.document.downloadUrl);
      setMsg('Profile photograph uploaded. Click Save Profile to apply.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Photo upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const skills = skillsText.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      await api('/api/student/profile', {
        method: 'PUT',
        json: {
          fullName: fullName.trim(),
          studentIdNo: studentIdNo.trim(),
          institution: institution.trim(),
          program: program.trim(),
          department: department.trim(),
          level: Number(level),
          phone: phone.trim() || undefined,
          preferredIndustry: preferredIndustry.trim(),
          preferredLocation: preferredLocation.trim(),
          skills,
          bio: bio.trim(),
          portfolioUrl: portfolioUrl.trim() || undefined,
          photoUrl: photoUrl || undefined,
        },
      });
      setMsg('Profile saved successfully! Your internship recommendations have been updated.');
    } catch (error) {
      if (error instanceof ApiError) setErr(error.fields?.[0]?.message || error.message);
      else setErr(error instanceof Error ? error.message : 'Could not update profile');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="skeleton" style={{ height: 360 }} />;

  return (
    <div className="stack" style={{ maxWidth: 740 }}>
      <div>
        <h1 style={{ margin: 0 }}>My Student Profile</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          Manage your personal and academic information. CV uploading is optional and never mandatory.
        </p>
      </div>

      {msg && <div className="alert ok" role="alert">{msg}</div>}
      {err && <div className="alert error" role="alert">{err}</div>}

      <form onSubmit={submit} className="card stack">
        <div className="row" style={{ gap: '1rem', alignItems: 'center' }}>
          {photoUrl ? (
            <img src={photoUrl} alt="Student profile" width={72} height={72} style={{ borderRadius: '50%', objectFit: 'cover' }} />
          ) : (
            <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--brand-soft)', color: 'var(--brand)', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '1.5rem' }}>
              {fullName.charAt(0).toUpperCase() || 'S'}
            </div>
          )}
          <div className="field" style={{ flex: 1, marginBottom: 0 }}>
            <label htmlFor="photo">Profile Photograph (optional · PNG/JPG)</label>
            <input
              id="photo"
              type="file"
              className="input"
              accept=".png,.jpg,.jpeg"
              onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])}
            />
          </div>
        </div>

        <div className="row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="fname">Full Name</label>
            <input id="fname" className="input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="sidno">Student ID</label>
            <input id="sidno" className="input" placeholder="e.g. PU/2023/1234" value={studentIdNo} onChange={(e) => setStudentIdNo(e.target.value)} />
          </div>
        </div>

        <div className="row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="email">Email Address</label>
            <input id="email" className="input" value={email} disabled />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="phone">Phone Number</label>
            <input id="phone" className="input" placeholder="+233 24 000 0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label htmlFor="inst">Institution</label>
          <input id="inst" className="input" required value={institution} onChange={(e) => setInstitution(e.target.value)} />
        </div>

        <div className="row">
          <div className="field" style={{ flex: 2 }}>
            <label htmlFor="prog">Programme of Study</label>
            <input id="prog" className="input" required placeholder="e.g. BSc Information Technology" value={program} onChange={(e) => setProgram(e.target.value)} />
          </div>
          <div className="field" style={{ flex: 2 }}>
            <label htmlFor="dept">Department</label>
            <input id="dept" className="input" placeholder="e.g. Computer Science & IT" value={department} onChange={(e) => setDepartment(e.target.value)} />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="lvl">Level</label>
            <select id="lvl" className="input" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
              {[100, 200, 300, 400, 500, 600].map((l) => <option key={l} value={l}>Level {l}</option>)}
            </select>
          </div>
        </div>

        <div className="row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="pind">Preferred Internship Industry</label>
            <input id="pind" className="input" placeholder="e.g. Software, Banking, Healthcare" value={preferredIndustry} onChange={(e) => setPreferredIndustry(e.target.value)} />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="ploc">Preferred Internship Location / Region</label>
            <input
              id="ploc"
              className="input"
              list="ghana-regions-list"
              placeholder="e.g. Accra, Greater Accra, Kumasi"
              value={preferredLocation}
              onChange={(e) => setPreferredLocation(e.target.value)}
            />
            <datalist id="ghana-regions-list">
              {GHANA_REGIONS.map((r) => <option key={r} value={r} />)}
            </datalist>
          </div>
        </div>

        <div className="field">
          <label htmlFor="skills">Skills (comma-separated)</label>
          <input id="skills" className="input" placeholder="e.g. accounting, excel, python, react, networking" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="port">Portfolio / LinkedIn URL (optional)</label>
          <input id="port" className="input" type="url" placeholder="https://..." value={portfolioUrl} onChange={(e) => setPortfolioUrl(e.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="bio">Short Bio / Attachment Objective</label>
          <textarea id="bio" className="input" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
        </div>

        <button className="btn btn-primary btn-lg" disabled={busy}>
          {busy ? 'Saving…' : 'Save Student Profile'}
        </button>
      </form>
    </div>
  );
}
