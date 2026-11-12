import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../lib/api';
import { useMyPermissions } from '../hooks/roles';
import { useSessionUser } from '../hooks/clinical';

type Note = {
  id: string;
  kind: string;
  body: string;
  status: 'draft' | 'signed' | 'amended';
  authorId: string;
  authorName: string;
  signedAt: string | null;
  amendsId: string | null;
  amendReason: string | null;
  amendedById: string | null;
  createdAt: string;
};
const KINDS: Array<[string, string]> = [
  ['progress', 'Progress'],
  ['consult', 'Consultation'],
  ['procedure', 'Procedure'],
  ['discharge', 'Discharge'],
  ['other', 'Other'],
];
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/**
 * A patient's clinical notes. A draft is its author's alone until they sign
 * it; after that the text is fixed, and a correction is a signed amendment
 * that names the note and the reason. The server enforces each of these; the
 * panel only hides the buttons that would be refused.
 */
export function ClinicalNotesPanel({ patientId }: { patientId: string }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { can } = useMyPermissions();
  const me = useSessionUser();
  const [kind, setKind] = useState('progress');
  const [body, setBody] = useState('');
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [amending, setAmending] = useState<{
    id: string;
    body: string;
    reason: string;
  } | null>(null);
  const key = ['clinical-notes', patientId];
  const notes = useQuery({
    queryKey: key,
    queryFn: async () => (await apiFetch<{ notes: Note[] }>(`/patients/${encodeURIComponent(patientId)}/notes`)).notes,
    enabled: Boolean(patientId) && can('note:read'),
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: key });
  const run = useMutation({
    mutationFn: ({ url, method, payload }: { url: string; method: string; payload?: unknown; done: string }) =>
      apiFetch(url, {
        method,
        ...(payload !== undefined && { body: JSON.stringify(payload) }),
      }),
    onSuccess: (_d, v) => {
      showToast(v.done);
      refresh();
    },
    onError: (e) => showToast(errorText(e, 'The note could not be saved')),
  });

  if (!can('note:read')) return null;
  const byId = new Map((notes.data ?? []).map((n) => [n.id, n]));
  return (
    <Card>
      <div className="card-h">
        <h3>Clinical notes</h3>
      </div>
      <div style={{ padding: '0 16px 16px' }}>
        {can('note:create') ? (
          <div style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <select className="input" style={{ width: 160 }} value={kind} onChange={(e) => setKind(e.target.value)}>
                {KINDS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <textarea className="input" rows={3} placeholder="Write a note… it stays a draft until you sign it" value={body} onChange={(e) => setBody(e.target.value)} />
            <div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                disabled={!body.trim() || run.isPending}
                onClick={() => {
                  run.mutate({
                    url: `/patients/${encodeURIComponent(patientId)}/notes`,
                    method: 'POST',
                    payload: { kind, body: body.trim() },
                    done: 'Draft saved',
                  });
                  setBody('');
                }}
              >
                Save draft
              </button>
            </div>
          </div>
        ) : null}
        {notes.isLoading ? <span className="muted">Loading…</span> : null}
        {notes.data && !notes.data.length ? <span className="muted">No notes yet</span> : null}
        <div style={{ display: 'grid', gap: 10 }}>
          {(notes.data ?? []).map((n) => {
            const mine = n.authorId === me?.id;
            return (
              <div
                key={n.id}
                style={{
                  borderTop: '1px solid var(--color-border)',
                  paddingTop: 8,
                  opacity: n.status === 'amended' ? 0.7 : 1,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    gap: 6,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    fontSize: 13,
                  }}
                >
                  <strong>{KINDS.find(([v]) => v === n.kind)?.[1] ?? n.kind}</strong>
                  <Badge variant={n.status === 'signed' ? 'success' : n.status === 'draft' ? 'yellow' : 'muted'}>{n.status}</Badge>
                  <span className="muted">
                    {n.authorName} · {n.signedAt ? `signed ${when(n.signedAt)}` : `drafted ${when(n.createdAt)}`}
                  </span>
                </div>
                {n.amendsId ? (
                  <div className="muted" style={{ fontSize: 12 }}>
                    Amends the note of {byId.get(n.amendsId) ? when(byId.get(n.amendsId)!.createdAt) : 'an earlier date'} — {n.amendReason}
                  </div>
                ) : null}
                {n.status === 'amended' ? (
                  <div className="muted" style={{ fontSize: 12 }}>
                    Corrected by a later amendment
                  </div>
                ) : null}
                {editing?.id === n.id ? (
                  <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
                    <textarea className="input" rows={3} value={editing.body} onChange={(e) => setEditing({ id: n.id, body: e.target.value })} />
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        disabled={!editing.body.trim() || run.isPending}
                        onClick={() => {
                          run.mutate({
                            url: `/notes/${n.id}`,
                            method: 'PATCH',
                            payload: { body: editing.body.trim() },
                            done: 'Draft updated',
                          });
                          setEditing(null);
                        }}
                      >
                        Save
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{n.body}</div>
                )}
                {amending?.id === n.id ? (
                  <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
                    <textarea className="input" rows={3} value={amending.body} onChange={(e) => setAmending({ ...amending, body: e.target.value })} />
                    <input className="input" placeholder="Reason for the amendment" value={amending.reason} onChange={(e) => setAmending({ ...amending, reason: e.target.value })} />
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!amending.body.trim() || amending.reason.trim().length < 3 || run.isPending}
                        onClick={() => {
                          run.mutate({
                            url: `/notes/${n.id}/amend`,
                            method: 'POST',
                            payload: {
                              body: amending.body.trim(),
                              reason: amending.reason.trim(),
                            },
                            done: 'Amendment signed',
                          });
                          setAmending(null);
                        }}
                      >
                        Sign amendment
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAmending(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  {n.status === 'draft' && mine && editing?.id !== n.id ? (
                    <>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing({ id: n.id, body: n.body })}>
                        Edit
                      </button>
                      {can('note:sign') ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={run.isPending}
                          onClick={() => {
                            if (window.confirm('Sign this note? It cannot be edited after.'))
                              run.mutate({
                                url: `/notes/${n.id}/sign`,
                                method: 'POST',
                                done: 'Note signed',
                              });
                          }}
                        >
                          Sign
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={run.isPending}
                        onClick={() => {
                          if (window.confirm('Discard this draft?'))
                            run.mutate({
                              url: `/notes/${n.id}`,
                              method: 'DELETE',
                              done: 'Draft discarded',
                            });
                        }}
                      >
                        Discard
                      </button>
                    </>
                  ) : null}
                  {n.status === 'signed' && can('note:amend') && amending?.id !== n.id ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAmending({ id: n.id, body: n.body, reason: '' })}>
                      Amend
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
