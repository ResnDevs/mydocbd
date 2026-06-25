import type { QueueEntry } from '@connected-care/types';
import {
  getQueueEntries,
  getQueueStats,
  queueState,
  toQueueEntry,
  type ArrivedPatient,
  type QueuePatientRaw,
  type QueueState,
  type QueueVitals,
} from '../data/queue';

type QueueListener = (state: QueueState) => void;

const listeners = new Set<QueueListener>();

function notify(): void {
  listeners.forEach((fn) => fn(queueState));
}

export function subscribeQueue(listener: QueueListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getQueueState(): QueueState {
  return queueState;
}

export function getQueueList(): QueueEntry[] {
  return getQueueEntries();
}

export function getStats() {
  return getQueueStats();
}

export function setQueuePaused(paused: boolean): void {
  queueState.paused = paused;
  notify();
}

export function checkInArrived(
  arrivedIndex: number,
  vitals?: QueueVitals | null,
): { token: string; patient: QueuePatientRaw } | null {
  const arrived = queueState.arrived[arrivedIndex];
  if (!arrived) return null;

  const token = `A-${queueState.nextTokenNumber}`;
  queueState.nextTokenNumber += 1;

  const reason = arrived.appointment.includes('·')
    ? arrived.appointment.split('·').slice(1).join('·').trim()
    : arrived.appointment;

  const patient: QueuePatientRaw = {
    token,
    name: arrived.name,
    ageMeta: arrived.ageMeta,
    reason,
    waitMinutes: 0,
    vitals: vitals ?? null,
  };

  queueState.arrived.splice(arrivedIndex, 1);
  queueState.waiting.push(patient);
  notify();

  return { token, patient };
}

export function callNextPatient(): QueuePatientRaw | null {
  if (queueState.paused || queueState.waiting.length === 0) return null;

  if (queueState.current) {
    queueState.completed.unshift({
      token: queueState.current.token,
      name: queueState.current.name,
      ageMeta: queueState.current.ageMeta,
    });
  }

  const next = queueState.waiting.shift()!;
  queueState.current = next;
  notify();
  return next;
}

export function completeCurrentPatient(): void {
  if (!queueState.current) return;

  queueState.completed.unshift({
    token: queueState.current.token,
    name: queueState.current.name,
    ageMeta: queueState.current.ageMeta,
  });
  queueState.current = null;
  notify();
}

export function skipCurrentPatient(): void {
  if (!queueState.current) return;

  queueState.waiting.unshift(queueState.current);
  queueState.current = null;
  notify();
}

export function moveWaitingUp(index: number): void {
  if (index <= 0 || index >= queueState.waiting.length) return;
  const temp = queueState.waiting[index];
  queueState.waiting[index] = queueState.waiting[index - 1];
  queueState.waiting[index - 1] = temp;
  notify();
}

export function moveWaitingDown(index: number): void {
  if (index < 0 || index >= queueState.waiting.length - 1) return;
  const temp = queueState.waiting[index];
  queueState.waiting[index] = queueState.waiting[index + 1];
  queueState.waiting[index + 1] = temp;
  notify();
}

export function removeFromWaiting(index: number): void {
  if (index < 0 || index >= queueState.waiting.length) return;
  queueState.waiting.splice(index, 1);
  notify();
}

export function addArrivedPatient(patient: ArrivedPatient): void {
  queueState.arrived.push(patient);
  notify();
}

export function resetQueue(): void {
  queueState.current = null;
  queueState.waiting = [];
  queueState.arrived = [];
  queueState.completed = [];
  queueState.nextTokenNumber = 1;
  queueState.paused = false;
  notify();
}

export { toQueueEntry };
