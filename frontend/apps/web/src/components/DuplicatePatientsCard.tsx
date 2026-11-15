import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../lib/api';
import { useMyPermissions } from '../hooks/roles';

type Person = {
  id: string;
  name: string;
  age: number;
  sex: string;
  phone: string;
  createdAt: string;
};
type Pair = { a: Person; b: Person; reason: string; similar?: boolean };
const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/**
 * Possible duplicate registrations, newest first, for whoever may merge them.
 * A merge keeps the record chosen and moves everything from the other onto
 * it; the other's ID keeps working as an alias. The server refuses pairs it
 * cannot merge safely (two logins, two current admissions) and says why.
 */
export function DuplicatePatientsCard() {
  const { can } = useMyPermissions();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const pairs = useQuery({
    queryKey: ['patients', 'duplicates'],
    queryFn: async () => (await apiFetch<{ pairs: Pair[] }>('/patients/duplicates')).pairs,
    enabled: can('patient:merge'),
  });
  const merge = useMutation({
    mutationFn: ({ from, into, reason }: { from: Person; into: Person; reason: string }) =>
      apiFetch<{ moved: Record<string, number> }>(`/patients/${encodeURIComponent(from.id)}/merge`, { method: 'POST', body: JSON.stringify({ intoId: into.id, reason }) }),
    onSuccess: (r, v) => {
      const rows = Object.values(r.moved).reduce((a, b) => a + b, 0);
      showToast(`${v.from.id} merged into ${v.into.id} · ${rows} records moved`);
      void qc.invalidateQueries({ queryKey: ['patients'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not merge'),
  });
  if (!can('patient:merge') || !pairs.data?.length) return null;
  const ask = (from: Person, into: Person) => {
    const reason = window.prompt(
      `Merge ${from.id} (${from.name}) INTO ${into.id}?\n\nEverything on ${from.id} moves to ${into.id} and ${from.id} is removed. This cannot be undone.\n\nWhy are these the same person?`,
    );
    if (reason && reason.trim().length >= 3) merge.mutate({ from, into, reason: reason.trim() });
  };
  const who = (p: Person) => `${p.id} · ${p.name}, ${p.age}${p.sex} · ${p.phone} · registered ${day(p.createdAt)}`;
  return (
    <Card style={{ marginBottom: 16 }}>
      <div className="card-h">
        <h3>Possible duplicates ({pairs.data.length})</h3>
      </div>
      <div
        style={{
          display: 'grid',
          gap: 10,
          fontSize: 13,
          padding: '0 16px 16px',
        }}
      >
        {pairs.data.map((p) => (
          <div
            key={`${p.a.id}-${p.b.id}`}
            style={{
              borderTop: '1px solid var(--color-border)',
              paddingTop: 8,
              display: 'grid',
              gap: 4,
            }}
          >
            <span className="muted">
              {p.reason}
              {p.similar ? ' — the names are spelt differently; check they are one person before merging' : ''}
            </span>
            <span>{who(p.a)}</span>
            <span>{who(p.b)}</span>
            <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-ghost btn-sm" disabled={merge.isPending} onClick={() => ask(p.b, p.a)}>
                Keep {p.a.id}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={merge.isPending} onClick={() => ask(p.a, p.b)}>
                Keep {p.b.id}
              </button>
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
