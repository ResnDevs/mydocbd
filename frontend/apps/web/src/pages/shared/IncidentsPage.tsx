import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Card, PageHeader, useToast } from "@connected-care/ui";
import { AdminPortal } from "../../layouts/AdminPortal";
import { AssistantPortal } from "../../layouts/AssistantPortal";
import { OrgPortal } from "../../layouts/OrgPortal";
import { apiFetch } from "../../lib/api";
import { useMyPermissions } from "../../hooks/roles";

/**
 * Incidents: anyone holding incident:create reports one; someone holding
 * incident:review, never the reporter, reviews it once. Reporters see their
 * own; reviewers see all. Transfusion reactions arrive here by themselves.
 */

type Incident = {
  id: string;
  number: number;
  kind: string;
  occurredAt: string;
  location: string;
  narrative: string;
  patient: { id: string; name: string } | null;
  equipment: { id: string; name: string } | null;
  fromTransfusion: boolean;
  reportedByName: string;
  status: "open" | "reviewed";
  harm: string | null;
  findings: string | null;
  actions: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
};

const KINDS = [
  "clinical",
  "medication",
  "fall",
  "transfusion",
  "equipment",
  "infection",
  "security",
  "other",
] as const;
const HARM = ["none", "minor", "moderate", "severe", "death"] as const;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
/** A datetime-local value for now, in local time. */
const nowLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

type Portal = "admin" | "desk" | "org";
function Frame({
  portal,
  children,
}: {
  portal: Portal;
  children: ReactNode;
}) {
  if (portal === "admin") return <AdminPortal activePage="incidents" title="Incidents">{children}</AdminPortal>;
  if (portal === "org") return <OrgPortal activePage="incidents" title="Incidents">{children}</OrgPortal>;
  return <AssistantPortal activePage="incidents" title="Incidents">{children}</AssistantPortal>;
}

function Review({ incident }: { incident: Incident }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [harm, setHarm] = useState<string>("none");
  const [findings, setFindings] = useState("");
  const [actions, setActions] = useState("");
  const review = useMutation({
    mutationFn: () =>
      apiFetch(`/incidents/${incident.id}/review`, {
        method: "POST",
        body: JSON.stringify({
          harm,
          findings: findings.trim(),
          actions: actions.trim(),
        }),
      }),
    onSuccess: () => {
      showToast("Review recorded");
      void qc.invalidateQueries({ queryKey: ["incidents"] });
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : "Could not record the review"),
  });
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 8,
        alignItems: "flex-end",
        paddingTop: 8,
        borderTop: "1px dashed var(--color-border)",
      }}
    >
      <div className="auth-field" style={{ width: 130 }}>
        <label>Harm found</label>
        <select
          className="input"
          value={harm}
          onChange={(e) => setHarm(e.target.value)}
        >
          {HARM.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
      </div>
      <div className="auth-field" style={{ flex: "1 1 220px" }}>
        <label>Findings</label>
        <input
          className="input"
          value={findings}
          onChange={(e) => setFindings(e.target.value)}
          placeholder="What happened and why (10+ characters)"
        />
      </div>
      <div className="auth-field" style={{ flex: "1 1 200px" }}>
        <label>Actions</label>
        <input
          className="input"
          value={actions}
          onChange={(e) => setActions(e.target.value)}
          placeholder="What was done"
        />
      </div>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={
          findings.trim().length < 10 ||
          actions.trim().length < 3 ||
          review.isPending
        }
        onClick={() => review.mutate()}
      >
        Record review
      </button>
    </div>
  );
}

export default function IncidentsPage({
  portal,
}: {
  portal: Portal;
}) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { can, isLoading: permsLoading } = useMyPermissions();
  const canReport = can("incident:create");
  const canReview = can("incident:review");
  const [status, setStatus] = useState<"open" | "reviewed" | "">("open");
  const [open, setOpen] = useState<string | null>(null);
  const [kind, setKind] = useState<string>("fall");
  const [occurredAt, setOccurredAt] = useState(nowLocal);
  const [location, setLocation] = useState("");
  const [narrative, setNarrative] = useState("");

  const list = useQuery({
    queryKey: ["incidents", status],
    queryFn: () =>
      apiFetch<{ reviewer: boolean; incidents: Incident[] }>(
        `/incidents${status ? `?status=${status}` : ""}`,
      ),
    enabled: canReport || canReview,
  });

  const report = useMutation({
    mutationFn: () =>
      apiFetch("/incidents", {
        method: "POST",
        body: JSON.stringify({
          kind,
          occurredAt: new Date(occurredAt).toISOString(),
          location: location.trim(),
          narrative: narrative.trim(),
        }),
      }),
    onSuccess: () => {
      showToast("Incident reported");
      setLocation("");
      setNarrative("");
      setOccurredAt(nowLocal());
      void qc.invalidateQueries({ queryKey: ["incidents"] });
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : "Could not report"),
  });

  const rows = list.data?.incidents ?? [];

  return (
    <Frame portal={portal}>
      <PageHeader
        title="Incidents"
        subtitle={
          list.data
            ? list.data.reviewer
              ? "Every incident in this clinic"
              : "Incidents you reported"
            : "Report what went wrong, or nearly did"
        }
        actions={
          <select
            className="input"
            style={{ width: 150 }}
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
          >
            <option value="open">Awaiting review</option>
            <option value="reviewed">Reviewed</option>
            <option value="">All</option>
          </select>
        }
      />

      {!permsLoading && !canReport && !canReview ? (
        <Card>
          <p className="muted" style={{ padding: 24, textAlign: "center" }}>
            Reporting incidents needs the incident permission. Ask a clinic
            administrator.
          </p>
        </Card>
      ) : null}

      {canReport ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Report an incident</h3>
          </div>
          <div
            style={{
              padding: 16,
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              alignItems: "flex-end",
            }}
          >
            <div className="auth-field" style={{ width: 140 }}>
              <label>Kind</label>
              <select
                className="input"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div className="auth-field" style={{ width: 200 }}>
              <label>When</label>
              <input
                className="input"
                type="datetime-local"
                value={occurredAt}
                max={nowLocal()}
                onChange={(e) => setOccurredAt(e.target.value)}
              />
            </div>
            <div className="auth-field" style={{ flex: "1 1 140px" }}>
              <label>Where</label>
              <input
                className="input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ward 2, bed 4"
              />
            </div>
            <div className="auth-field" style={{ flex: "1 1 100%" }}>
              <label>What happened</label>
              <textarea
                className="input"
                rows={3}
                value={narrative}
                onChange={(e) => setNarrative(e.target.value)}
                placeholder="Facts only: what was seen, who was involved, what was done at once"
              />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={
                location.trim().length < 2 ||
                narrative.trim().length < 10 ||
                !occurredAt ||
                report.isPending
              }
              onClick={() => report.mutate()}
            >
              Report
            </button>
          </div>
        </Card>
      ) : null}

      {canReport || canReview ? (
        <Card>
          <div style={{ padding: 12 }}>
            {list.isLoading ? (
              <p className="muted">Loading…</p>
            ) : rows.length === 0 ? (
              <p className="muted" style={{ textAlign: "center", padding: 32 }}>
                No incidents{" "}
                {status === "open"
                  ? "awaiting review"
                  : status === "reviewed"
                    ? "reviewed yet"
                    : "recorded"}
              </p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {rows.map((i) => (
                  <div
                    key={i.id}
                    style={{
                      padding: "10px 12px",
                      border: "1px solid var(--color-border)",
                      borderRadius: 10,
                      display: "grid",
                      gap: 6,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          gap: 8,
                          flexWrap: "wrap",
                          alignItems: "center",
                        }}
                      >
                        <strong>#{i.number}</strong>
                        <Badge
                          variant={
                            i.kind === "transfusion" ? "danger" : undefined
                          }
                        >
                          {i.kind}
                        </Badge>
                        <span className="muted" style={{ fontSize: 13 }}>
                          {when(i.occurredAt)} · {i.location}
                        </span>
                        {i.status === "reviewed" ? (
                          <Badge
                            variant={i.harm === "none" ? undefined : "danger"}
                          >
                            harm: {i.harm}
                          </Badge>
                        ) : (
                          <Badge>awaiting review</Badge>
                        )}
                      </div>
                      {i.status === "open" && canReview ? (
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          onClick={() =>
                            setOpen((v) => (v === i.id ? null : i.id))
                          }
                        >
                          {open === i.id ? "Close" : "Review"}
                        </button>
                      ) : null}
                    </div>
                    <div style={{ fontSize: 14 }}>{i.narrative}</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      Reported by {i.reportedByName}
                      {i.fromTransfusion
                        ? " (raised by the transfusion record)"
                        : ""}
                      {i.patient
                        ? ` · patient ${i.patient.name} (${i.patient.id})`
                        : ""}
                      {i.equipment ? ` · ${i.equipment.name}` : ""}
                    </div>
                    {i.status === "reviewed" ? (
                      <div style={{ fontSize: 13, display: "grid", gap: 2 }}>
                        <div>
                          <span className="muted">Findings:</span> {i.findings}
                        </div>
                        <div>
                          <span className="muted">Actions:</span> {i.actions}
                        </div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          Reviewed by {i.reviewedByName}
                          {i.reviewedAt ? `, ${when(i.reviewedAt)}` : ""}
                        </div>
                      </div>
                    ) : null}
                    {open === i.id ? <Review incident={i} /> : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      ) : null}
    </Frame>
  );
}
