import crypto from 'node:crypto';
import type { Prisma } from '@connected-care/db';
import { prisma } from '@connected-care/db';
import { loadEnv } from '@connected-care/backend-shared';
import { buildJitsiRoomJwt } from '../lib/jitsi-jwt.js';

export type TeleconsultRoom = {
  provider: 'daily' | 'jitsi';
  roomName: string;
  joinUrl: string;
  roomPassword?: string;
};

type StoredRoom = { provider: 'daily' | 'jitsi'; roomName: string; joinUrl: string; roomPassword?: string };

async function loadStoredRoom(orgId: string, appointmentId: string): Promise<StoredRoom | null> {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings ?? {}) as Record<string, unknown>;
  const key = `teleconsult:${appointmentId}`;
  const stored = settings[key];
  if (stored && typeof stored === 'object' && stored !== null && 'joinUrl' in stored) {
    return stored as StoredRoom;
  }
  return null;
}

async function saveStoredRoom(orgId: string, appointmentId: string, room: StoredRoom) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
  settings[`teleconsult:${appointmentId}`] = room;
  await prisma.organization.update({
    where: { id: orgId },
    data: { settings: settings as Prisma.InputJsonValue },
  });
}

/** Daily.co when `DAILY_API_KEY` is set; otherwise configurable Jitsi with stable room per appointment. */
export async function getTeleconsultRoom(appointmentId: string, orgId?: string): Promise<TeleconsultRoom> {
  if (orgId) {
    const cached = await loadStoredRoom(orgId, appointmentId);
    if (cached) return cached;
  }

  const env = loadEnv();
  const roomName = `cc-${appointmentId}-${crypto.randomBytes(4).toString('hex')}`;

  if (env.DAILY_API_KEY) {
    try {
      const res = await fetch('https://api.daily.co/v1/rooms', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.DAILY_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: roomName,
          properties: {
            exp: Math.floor(Date.now() / 1000) + 4 * 60 * 60,
            enable_chat: true,
            start_video_off: false,
            start_audio_off: false,
          },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { url?: string; name?: string };
        if (data.url) {
          const room: TeleconsultRoom = { provider: 'daily', roomName: data.name ?? roomName, joinUrl: data.url };
          if (orgId) await saveStoredRoom(orgId, appointmentId, room);
          return room;
        }
      }
      if (res.status === 400) {
        const existing = await fetch(`https://api.daily.co/v1/rooms/${encodeURIComponent(roomName)}`, {
          headers: { Authorization: `Bearer ${env.DAILY_API_KEY}` },
        });
        if (existing.ok) {
          const data = (await existing.json()) as { url?: string; name?: string };
          if (data.url) {
            const room: TeleconsultRoom = { provider: 'daily', roomName: data.name ?? roomName, joinUrl: data.url };
            if (orgId) await saveStoredRoom(orgId, appointmentId, room);
            return room;
          }
        }
      }
    } catch {
      /* fall through to Jitsi */
    }
  }

  const domain = (env.JITSI_DOMAIN ?? 'meet.jit.si').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const roomPassword = crypto.randomBytes(4).toString('hex');
  const jwt = buildJitsiRoomJwt(domain, roomName);
  if (!jwt && env.NODE_ENV === 'production' && !env.DAILY_API_KEY) {
    throw new Error(
      'Production teleconsult requires DAILY_API_KEY or JITSI_APP_ID + JITSI_APP_SECRET — public Jitsi rooms are not allowed',
    );
  }
  let joinUrl = `https://${domain}/${encodeURIComponent(roomName)}`;
  if (jwt) joinUrl += `?jwt=${encodeURIComponent(jwt)}`;
  joinUrl +=
    `#config.prejoinPageEnabled=true&config.requireDisplayName=true` +
    `&config.startWithAudioMuted=false&config.startWithVideoMuted=false` +
    `&interfaceConfig.APP_NAME=Connected%20Care`;

  const room: TeleconsultRoom = { provider: 'jitsi', roomName, joinUrl, roomPassword };
  if (orgId) await saveStoredRoom(orgId, appointmentId, room);
  return room;
}
