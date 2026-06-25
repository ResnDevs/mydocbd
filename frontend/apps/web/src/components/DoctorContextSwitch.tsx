import { useAssistantSession } from '../context/AssistantSessionContext';
import { useToast } from '@connected-care/ui';

export function DoctorContextSwitch() {
  const { links, context, setDoctor, setChamber, isLoading, activeDoctorName, activeChamberName } = useAssistantSession();
  const { showToast } = useToast();
  if (isLoading || !context || links.length === 0) return null;

  const activeLink = links.find((l) => l.doctor.id === context.doctorId) ?? links[0];

  const onDoctorChange = (doctorId: string) => {
    void setDoctor(doctorId).then(() => {
      const doc = links.find((l) => l.doctor.id === doctorId)?.doctor.name ?? activeDoctorName;
      const ch = links.find((l) => l.doctor.id === doctorId)?.chambers[0]?.name ?? activeChamberName;
      showToast(`Switched to ${doc} · ${ch}`);
    });
  };

  const onChamberChange = (chamberId: string) => {
    void setChamber(chamberId).then(() => {
      const ch = activeLink.chambers.find((c) => c.id === chamberId)?.name ?? activeChamberName;
      showToast(`Switched to ${activeDoctorName} · ${ch}`);
    });
  };

  return (
    <div className="ctx-switch">
      <span className="ctx-label">Working as</span>
      <select
        value={context.doctorId}
        onChange={(e) => onDoctorChange(e.target.value)}
        aria-label="Select doctor"
      >
        {links.map((l) => (
          <option key={l.doctor.id} value={l.doctor.id}>
            {l.doctor.name} · {l.doctor.spec}
          </option>
        ))}
      </select>
      <select
        value={context.chamberId}
        onChange={(e) => onChamberChange(e.target.value)}
        aria-label="Select chamber"
      >
        {activeLink.chambers.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}
