import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Card, useToast } from "@connected-care/ui";
import { apiFetch } from "../../lib/api";

/**
 * The Equipment page's maintenance contracts and facility work orders.
 * Contracts are written by equipment:administer and read by equipment:read;
 * work orders are reported by anyone who can see equipment, worked by
 * engineers, and closed by someone other than whoever marked them done.
 */

export type Contract = {
  id: string;
  equipmentId: string;
  kind: "amc" | "cmc" | "warranty" | "calibration";
  vendor: string;
  reference: string | null;
  startsOn: string;
  endsOn: string;
  costBdt: number;
  coversParts: boolean;
  endedOn: string | null;
  endReason: string | null;
  state: "running" | "expiring" | "upcoming" | "ended";
  equipment?: { id: string; name: string };
};

const KIND_LABEL: Record<Contract["kind"], string> = {
  amc: "AMC",
  cmc: "CMC",
  warranty: "Extended warranty",
  calibration: "Calibration",
};
const STATE_LABEL: Record<Contract["state"], string> = {
  running: "Running",
  expiring: "Expiring within 30 days",
  upcoming: "Not started",
  ended: "Ended",
};
const ymd = (s: string) =>
  new Date(`${s}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const today = () => new Date().toISOString().slice(0, 10);

function ContractLine({
  c,
  canAdminister,
  showItem,
}: {
  c: Contract;
  canAdminister: boolean;
  showItem?: boolean;
}) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const defaultEnd = today() < c.startsOn ? c.startsOn : today() > c.endsOn ? c.endsOn : today();
  const [ending, setEnding] = useState(false);
  const [endedOn, setEndedOn] = useState(defaultEnd);
  const [endReason, setEndReason] = useState("");
  const end = useMutation({
    mutationFn: (body: { endedOn: string; reason: string }) =>
      apiFetch(`/equipment/contracts/${c.id}/end`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      showToast("Contract ended");
      setEnding(false);
      setEndReason("");
      void qc.invalidateQueries({ queryKey: ["equipment"] });
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : "Could not end the contract"),
  });
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          alignItems: "center",
          fontSize: 13,
        }}
      >
        {showItem && c.equipment ? <strong>{c.equipment.name}</strong> : null}
        <span>{KIND_LABEL[c.kind]}</span>
        <span className="muted">
          {c.vendor}
          {c.reference ? ` · ${c.reference}` : ""}
        </span>
        <span className="muted">
          {ymd(c.startsOn)} – {ymd(c.endedOn ?? c.endsOn)}
        </span>
        {c.costBdt ? (
          <span className="muted">৳{c.costBdt.toLocaleString("en-BD")}</span>
        ) : null}
        {c.coversParts ? <span className="muted">parts covered</span> : null}
        <Badge variant={c.state === "expiring" ? "danger" : undefined}>
          {STATE_LABEL[c.state]}
        </Badge>
        {c.endReason ? (
          <span className="muted">ended early: {c.endReason}</span>
        ) : null}
        {canAdminister && !c.endedOn && c.state !== "ended" ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={end.isPending}
            onClick={() => {
              setEndedOn(defaultEnd);
              setEnding((v) => !v);
            }}
          >
            {ending ? "Cancel" : "End early"}
          </button>
        ) : null}
      </div>
      {ending ? (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 13 }}>
          <input
            className="input"
            type="date"
            aria-label="Contract end date"
            style={{ width: 155 }}
            min={c.startsOn}
            max={c.endsOn}
            value={endedOn}
            onChange={(e) => setEndedOn(e.target.value)}
          />
          <input
            className="input"
            aria-label="Reason for ending early"
            style={{ flex: "1 1 200px" }}
            placeholder={`Why end the ${c.vendor} contract early?`}
            maxLength={300}
            value={endReason}
            onChange={(e) => setEndReason(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!endedOn || endReason.trim().length < 3 || end.isPending}
            onClick={() => end.mutate({ endedOn, reason: endReason.trim() })}
          >
            Confirm end
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** One item's contracts, and the form to add one. */
export function ItemContracts({
  equipmentId,
  contracts,
  canAdminister,
  retired,
}: {
  equipmentId: string;
  contracts: Contract[];
  canAdminister: boolean;
  retired: boolean;
}) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [kind, setKind] = useState<Contract["kind"]>("amc");
  const [vendor, setVendor] = useState("");
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState("");
  const [cost, setCost] = useState("");
  const [coversParts, setCoversParts] = useState(false);
  const add = useMutation({
    mutationFn: () =>
      apiFetch(`/equipment/${equipmentId}/contracts`, {
        method: "POST",
        body: JSON.stringify({
          kind,
          vendor: vendor.trim(),
          startsOn,
          endsOn,
          costBdt: cost ? Number(cost) : 0,
          coversParts,
        }),
      }),
    onSuccess: () => {
      showToast("Contract added");
      setVendor("");
      setEndsOn("");
      setCost("");
      void qc.invalidateQueries({ queryKey: ["equipment"] });
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : "Could not add the contract"),
  });
  return (
    <div>
      <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
        Maintenance contracts
      </div>
      <div style={{ display: "grid", gap: 6 }}>
        {contracts.map((c) => (
          <ContractLine key={c.id} c={c} canAdminister={canAdminister} />
        ))}
        {contracts.length === 0 ? (
          <span className="muted" style={{ fontSize: 12 }}>
            None
          </span>
        ) : null}
      </div>
      {canAdminister && !retired ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "flex-end",
            marginTop: 8,
          }}
        >
          <div className="auth-field" style={{ width: 150 }}>
            <label>Contract</label>
            <select
              className="input"
              value={kind}
              onChange={(e) => setKind(e.target.value as Contract["kind"])}
            >
              {Object.entries(KIND_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div className="auth-field" style={{ flex: "1 1 140px" }}>
            <label>Vendor</label>
            <input
              className="input"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
            />
          </div>
          <div className="auth-field" style={{ width: 150 }}>
            <label>From</label>
            <input
              className="input"
              type="date"
              value={startsOn}
              onChange={(e) => setStartsOn(e.target.value)}
            />
          </div>
          <div className="auth-field" style={{ width: 150 }}>
            <label>To</label>
            <input
              className="input"
              type="date"
              value={endsOn}
              min={startsOn}
              onChange={(e) => setEndsOn(e.target.value)}
            />
          </div>
          <div className="auth-field" style={{ width: 110 }}>
            <label>Cost (৳)</label>
            <input
              className="input"
              type="number"
              min={0}
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
          </div>
          <label
            style={{
              display: "flex",
              gap: 6,
              alignItems: "center",
              fontSize: 13,
            }}
          >
            <input
              type="checkbox"
              checked={coversParts}
              onChange={(e) => setCoversParts(e.target.checked)}
            />
            Covers parts
          </label>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            disabled={
              vendor.trim().length < 2 || !startsOn || !endsOn || add.isPending
            }
            onClick={() => add.mutate()}
          >
            Add contract
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Every contract in the clinic, soonest to end first. */
export function ContractsTab({ canAdminister }: { canAdminister: boolean }) {
  const q = useQuery({
    queryKey: ["equipment", "contracts"],
    queryFn: () => apiFetch<{ contracts: Contract[] }>("/equipment/contracts"),
  });
  const rows = (q.data?.contracts ?? []).filter((c) => c.state !== "ended");
  const ended = (q.data?.contracts ?? []).filter((c) => c.state === "ended");
  return (
    <Card>
      <div style={{ padding: 12, display: "grid", gap: 8 }}>
        {q.isLoading ? <p className="muted">Loading…</p> : null}
        {!q.isLoading && rows.length === 0 ? (
          <p className="muted" style={{ textAlign: "center", padding: 24 }}>
            No running contracts. Add one from an item’s history.
          </p>
        ) : null}
        {rows.map((c) => (
          <ContractLine
            key={c.id}
            c={c}
            canAdminister={canAdminister}
            showItem
          />
        ))}
        {ended.length ? (
          <details>
            <summary className="muted" style={{ fontSize: 13 }}>
              Ended ({ended.length})
            </summary>
            <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
              {ended.map((c) => (
                <ContractLine key={c.id} c={c} canAdminister={false} showItem />
              ))}
            </div>
          </details>
        ) : null}
      </div>
    </Card>
  );
}

type WorkOrder = {
  id: string;
  number: number;
  title: string;
  location: string;
  description: string;
  priority: "low" | "normal" | "urgent";
  equipment: { id: string; name: string } | null;
  status:
    "reported" | "assigned" | "in_progress" | "done" | "closed" | "cancelled";
  reportedByName: string;
  assignedToName: string | null;
  doneByName: string | null;
  doneNote: string | null;
  closedByName: string | null;
};

const WO_STATUS: Record<WorkOrder["status"], string> = {
  reported: "Reported",
  assigned: "Assigned",
  in_progress: "In progress",
  done: "Done, to check",
  closed: "Closed",
  cancelled: "Cancelled",
};

export function WorkOrdersTab({
  canAdminister,
  equipment,
}: {
  canAdminister: boolean;
  equipment: Array<{ id: string; name: string }>;
}) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState("open");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<WorkOrder["priority"]>("normal");
  const [equipmentId, setEquipmentId] = useState("");

  const q = useQuery({
    queryKey: ["equipment", "work-orders", status],
    queryFn: () =>
      apiFetch<{ workOrders: WorkOrder[] }>(`/work-orders?status=${status}`),
  });
  const refresh = () =>
    void qc.invalidateQueries({ queryKey: ["equipment", "work-orders"] });
  const report = useMutation({
    mutationFn: () =>
      apiFetch("/work-orders", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          location: location.trim(),
          description: description.trim(),
          priority,
          equipmentId: equipmentId || null,
        }),
      }),
    onSuccess: () => {
      showToast("Work order reported");
      setTitle("");
      setLocation("");
      setDescription("");
      setPriority("normal");
      setEquipmentId("");
      refresh();
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : "Could not report"),
  });
  const step = useMutation({
    mutationFn: ({
      id,
      action,
      body,
    }: {
      id: string;
      action: string;
      body?: unknown;
    }) =>
      apiFetch(`/work-orders/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify(body ?? {}),
      }),
    onSuccess: refresh,
    onError: (e) =>
      showToast(e instanceof Error ? e.message : "Could not update"),
  });
  const ask = (
    id: string,
    action: string,
    question: string,
    key: "to" | "note",
  ) => {
    const v = window.prompt(question);
    if (v && v.trim().length >= 2)
      step.mutate({ id, action, body: { [key]: v.trim() } });
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Card>
        <div className="card-h">
          <h3>Report a fault</h3>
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
          <div className="auth-field" style={{ flex: "1 1 180px" }}>
            <label>What is wrong</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Leaking tap"
            />
          </div>
          <div className="auth-field" style={{ flex: "1 1 140px" }}>
            <label>Where</label>
            <input
              className="input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ward 3 sluice"
            />
          </div>
          <div className="auth-field" style={{ width: 120 }}>
            <label>Priority</label>
            <select
              className="input"
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as WorkOrder["priority"])
              }
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div className="auth-field" style={{ flex: "1 1 160px" }}>
            <label>Equipment (optional)</label>
            <select
              className="input"
              value={equipmentId}
              onChange={(e) => setEquipmentId(e.target.value)}
            >
              <option value="">None — the building</option>
              {equipment.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </div>
          <div className="auth-field" style={{ flex: "1 1 100%" }}>
            <label>Details</label>
            <input
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={
              title.trim().length < 3 ||
              location.trim().length < 2 ||
              description.trim().length < 3 ||
              report.isPending
            }
            onClick={() => report.mutate()}
          >
            Report
          </button>
        </div>
      </Card>

      <Card>
        <div style={{ padding: 12, display: "grid", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <select
              className="input"
              style={{ width: 170 }}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="open">Open</option>
              <option value="done">Done, to check</option>
              <option value="closed">Closed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          {q.isLoading ? <p className="muted">Loading…</p> : null}
          {!q.isLoading && (q.data?.workOrders ?? []).length === 0 ? (
            <p className="muted" style={{ textAlign: "center", padding: 24 }}>
              Nothing here
            </p>
          ) : null}
          {(q.data?.workOrders ?? []).map((w) => (
            <div
              key={w.id}
              style={{
                padding: "10px 12px",
                border: "1px solid var(--color-border)",
                borderRadius: 10,
                display: "grid",
                gap: 4,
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
                  <strong>
                    #{w.number} {w.title}
                  </strong>
                  {w.priority !== "normal" ? (
                    <Badge
                      variant={w.priority === "urgent" ? "danger" : undefined}
                    >
                      {w.priority}
                    </Badge>
                  ) : null}
                  <Badge>{WO_STATUS[w.status]}</Badge>
                  <span className="muted" style={{ fontSize: 13 }}>
                    {w.location}
                    {w.equipment ? ` · ${w.equipment.name}` : ""}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {canAdminister &&
                  ["reported", "assigned"].includes(w.status) ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() =>
                          ask(w.id, "assign", "Assign to whom?", "to")
                        }
                      >
                        Assign
                      </button>
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() =>
                          step.mutate({ id: w.id, action: "start" })
                        }
                      >
                        Start
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          window.confirm(`Cancel #${w.number}?`) &&
                          step.mutate({ id: w.id, action: "cancel" })
                        }
                      >
                        Cancel
                      </button>
                    </>
                  ) : null}
                  {canAdminister &&
                  ["assigned", "in_progress"].includes(w.status) ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() =>
                        ask(w.id, "done", "What was done?", "note")
                      }
                    >
                      Mark done
                    </button>
                  ) : null}
                  {w.status === "done" ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          step.mutate({ id: w.id, action: "close" })
                        }
                      >
                        Checked — close
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          ask(w.id, "reopen", "What is still wrong?", "note")
                        }
                      >
                        Reopen
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
              <div
                className="muted"
                style={{ fontSize: 13, whiteSpace: "pre-wrap" }}
              >
                {w.description}
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                Reported by {w.reportedByName}
                {w.assignedToName ? ` · assigned to ${w.assignedToName}` : ""}
                {w.doneByName
                  ? ` · done by ${w.doneByName}${w.doneNote ? `: ${w.doneNote}` : ""}`
                  : ""}
                {w.closedByName ? ` · closed by ${w.closedByName}` : ""}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

type DowntimeItem = {
  id: string;
  name: string;
  category: string;
  location: string | null;
  status: string;
  faultCount: number;
  openFault: boolean;
  downtimeHours: number;
  mttrHours: number | null;
  availabilityPct: number;
};

/** Equipment downtime, fault count, MTTR, and availability over a selectable period. */
export function DowntimeTab() {
  const [days, setDays] = useState(90);
  const q = useQuery({
    queryKey: ["equipment", "downtime", days],
    queryFn: () =>
      apiFetch<{
        days: number;
        totalFaults: number;
        openFaults: number;
        totalDowntimeHours: number;
        items: DowntimeItem[];
      }>(`/equipment/downtime?days=${days}`),
  });
  const rows = q.data?.items ?? [];

  return (
    <Card>
      <div className="card-h" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div>
          <h3>Downtime &amp; reliability</h3>
          {q.data ? (
            <span className="muted" style={{ fontSize: 12 }}>
              {q.data.totalFaults} fault{q.data.totalFaults === 1 ? "" : "s"} · {q.data.openFaults} open · {q.data.totalDowntimeHours}h total downtime
            </span>
          ) : null}
        </div>
        <select className="input" style={{ width: 140 }} aria-label="Downtime window" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={365}>Last 365 days</option>
        </select>
      </div>
      <div style={{ padding: 12 }}>
        {q.isLoading ? <p className="muted">Loading…</p> : null}
        {!q.isLoading && rows.length === 0 ? (
          <p className="muted" style={{ textAlign: "center", padding: 24 }}>
            No active equipment recorded.
          </p>
        ) : null}
        {rows.length > 0 ? (
          <div className="cc-table-wrap">
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Equipment</th>
                  <th>Faults</th>
                  <th>Downtime</th>
                  <th>MTTR</th>
                  <th>Availability</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.name}</strong>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {r.category}
                        {r.location ? ` · ${r.location}` : ""}
                      </div>
                    </td>
                    <td>{r.faultCount}</td>
                    <td>{r.downtimeHours}h</td>
                    <td>{r.mttrHours !== null ? `${r.mttrHours}h` : "—"}</td>
                    <td>{r.availabilityPct}%</td>
                    <td>
                      <Badge variant={r.openFault ? "danger" : undefined}>
                        {r.openFault ? "Open fault" : "In service"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
