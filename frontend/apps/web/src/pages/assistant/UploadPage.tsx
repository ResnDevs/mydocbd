import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { apiFetch, getApiToken } from '../../lib/api';

type PatientRow = { id: string; name: string };
type ReportRow = { id: string; type: string; labSource: string | null; createdAt: string; url: string };

export default function UploadPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [patientId, setPatientId] = useState('');
  const [reportType, setReportType] = useState('Lab report');
  const [labSource, setLabSource] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const { data: patients = [] } = useQuery({
    queryKey: ['assistant-patients-list'],
    queryFn: async () => {
      const res = await apiFetch<{ items: PatientRow[] }>('/patients?limit=500');
      return res.items;
    },
  });

  const { data: recent = [] } = useQuery({
    queryKey: ['patient-reports', patientId],
    queryFn: () => apiFetch<ReportRow[]>(`/patients/${patientId}/reports`),
    enabled: !!patientId,
  });

  const upload = useMutation({
    mutationFn: async () => {
      if (!patientId || !file) throw new Error('Select patient and file');
      const form = new FormData();
      form.append('file', file);
      form.append('type', reportType);
      if (labSource) form.append('labSource', labSource);
      const token = getApiToken();
      const res = await fetch(`/api/v1/patients/${patientId}/reports`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: { message?: string } }).error?.message ?? 'Upload failed');
      }
      return res.json();
    },
    onSuccess: () => {
      showToast('Report uploaded');
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      void qc.invalidateQueries({ queryKey: ['patient-reports', patientId] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Upload failed'),
  });

  return (
    <AssistantPortal activePage="upload" title="Upload Reports">
      <PageHeader title="Upload reports" subtitle="Attach lab results, imaging, ECG to patient record" />
      <div className="card" style={{ maxWidth: 640 }}>
        <div style={{ padding: 20 }}>
          <div className="auth-field">
            <label>Patient</label>
            <select className="input" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
              <option value="">Select patient…</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="auth-field">
            <label>Report type</label>
            <select className="input" value={reportType} onChange={(e) => setReportType(e.target.value)}>
              <option>Lipid Profile</option>
              <option>ECG</option>
              <option>Chest X-ray</option>
              <option>HbA1c</option>
              <option>Lab report</option>
            </select>
          </div>
          <div className="auth-field">
            <label>Lab / source</label>
            <input className="input" value={labSource} onChange={(e) => setLabSource(e.target.value)} placeholder="Popular Diagnostics" />
          </div>
          <div style={{ border: '2px dashed var(--color-border)', borderRadius: 12, padding: 40, textAlign: 'center', marginBottom: 16 }}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>📄</div>
            <div>{file ? file.name : 'Drop PDF or image here'}</div>
            <input ref={fileRef} type="file" accept=".pdf,image/*" style={{ display: 'none' }} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <button type="button" className="btn btn-soft btn-sm" style={{ marginTop: 12 }} onClick={() => fileRef.current?.click()}>
              Browse files
            </button>
          </div>
          <button type="button" className="btn btn-primary" disabled={!patientId || !file || upload.isPending} onClick={() => upload.mutate()}>
            {upload.isPending ? 'Uploading…' : 'Upload & notify doctor'}
          </button>
        </div>
      </div>
      {patientId && (
        <div className="card" style={{ marginTop: 18, maxWidth: 640 }}>
          <div className="card-h"><h3>Recent uploads</h3></div>
          {recent.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>No reports yet</p>
          ) : (
            recent.map((r) => (
              <div key={r.id} style={{ display: 'flex', padding: '12px 20px', borderBottom: '1px solid var(--color-border)' }}>
                <span style={{ flex: 1 }}>{r.type}</span>
                <span className="muted">{r.labSource ?? '—'}</span>
                <span style={{ marginLeft: 12 }}><Badge variant="success">{new Date(r.createdAt).toLocaleDateString()}</Badge></span>
              </div>
            ))
          )}
        </div>
      )}
    </AssistantPortal>
  );
}
