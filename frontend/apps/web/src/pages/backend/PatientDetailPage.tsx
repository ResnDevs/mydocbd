import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { apiFetch } from '../../lib/api';
import { usePatient, usePatientHistory } from './hooks';

export default function BackendPatientDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: patient, isLoading } = usePatient(id);
  const { data: history = [] } = usePatientHistory(id);
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: '', phone: '', age: 0, sex: '', blood: '', conditions: '', allergies: '' });

  useEffect(() => {
    if (patient) {
      const conditions = patient.conditions as string[] | undefined;
      const allergies = patient.allergies as string[] | undefined;
      setForm({
        name: patient.name,
        phone: patient.phone,
        age: patient.age,
        sex: patient.sex,
        blood: patient.blood,
        conditions: conditions?.join(', ') ?? '',
        allergies: allergies?.join(', ') ?? '',
      });
    }
  }, [patient]);

  const save = async () => {
    try {
      await apiFetch(`/patients/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          age: form.age,
          sex: form.sex,
          blood: form.blood,
          conditions: form.conditions.split(',').map((s) => s.trim()).filter(Boolean),
          allergies: form.allergies.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      qc.invalidateQueries({ queryKey: ['backend-patient', id] });
      showToast('Patient updated');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Save failed');
    }
  };

  const purge = async () => {
    const typed = prompt(`GDPR purge removes portal login and all records for ${patient?.name}.\nType patient ID to confirm:\n${id}`);
    if (typed !== id) return;
    try {
      await apiFetch(`/patients/${id}/purge`, { method: 'POST', body: JSON.stringify({ confirm: id }) });
      showToast('Patient data purged');
      navigate('/backend/patients');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Purge failed');
    }
  };

  if (isLoading || !patient) {
    return (
      <BackendPortal activePage="patients" title="Patient">
        <p>Loading…</p>
      </BackendPortal>
    );
  }

  const vitals = patient.vitals as Record<string, unknown> | undefined;

  return (
    <BackendPortal activePage="patients" title={patient.name} breadcrumb={`Patients > ${patient.id}`}>
      <PageHeader
        title={patient.name}
        subtitle={`${patient.id} · ${patient.phone}`}
        actions={
          <>
            <button type="button" className="btn btn-primary btn-sm" onClick={save}>Save changes</button>
            <Link to="/backend/patients" className="btn btn-ghost btn-sm">← All patients</Link>
          </>
        }
      />
      <div className="grid-2">
        <Card>
          <div className="card-h"><h3>Edit demographics</h3></div>
          <div style={{ padding: 20, display: 'grid', gap: 12 }}>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" />
            <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              <input className="input" type="number" value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} placeholder="Age" />
              <input className="input" value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })} placeholder="Sex" />
              <input className="input" value={form.blood} onChange={(e) => setForm({ ...form, blood: e.target.value })} placeholder="Blood" />
            </div>
            <input className="input" value={form.conditions} onChange={(e) => setForm({ ...form, conditions: e.target.value })} placeholder="Conditions (comma-separated)" />
            <input className="input" value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="Allergies (comma-separated)" />
          </div>
        </Card>
        <Card>
          <div className="card-h"><h3>Vitals (JSON)</h3></div>
          <pre style={{ margin: 0, padding: 20, fontSize: 12 }}>{JSON.stringify(vitals ?? {}, null, 2)}</pre>
        </Card>
      </div>
      <div style={{ marginTop: 18 }}>
        <Card>
          <div className="card-h"><h3>Clinical history</h3></div>
          {history.length === 0 ? (
            <p style={{ padding: 20, color: 'var(--color-muted)' }}>No history events in database yet.</p>
          ) : (
            <div style={{ padding: '8px 20px 16px' }}>
              {history.map((h, i) => (
                <div key={h.id ?? i} style={{ padding: '12px 0', borderBottom: '1px solid var(--color-border)' }}>
                  <div style={{ fontWeight: 600 }}>{h.summary}</div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>{h.cat} · {h.date}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      <div style={{ marginTop: 18 }}>
        <Card>
          <div className="card-h"><h3>Data erasure (GDPR)</h3></div>
          <div style={{ padding: 20 }}>
            <p style={{ margin: '0 0 12px', color: 'var(--color-muted)', fontSize: 13 }}>
              Permanently deletes portal login, medical records, avatars, family profiles, and push tokens for this patient.
            </p>
            <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--color-danger)' }} onClick={() => void purge()}>
              GDPR purge patient data
            </button>
          </div>
        </Card>
      </div>
    </BackendPortal>
  );
}
