import crypto from "crypto";
import { DraftState } from "@/lib/engine/draftEngine";

interface DraftSessionRecord {
  state: DraftState;
  expiresAt: number;
}

interface DraftSessionCache {
  sessions: Map<string, DraftSessionRecord>;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24;

declare global {
  // eslint-disable-next-line no-var
  var draftSessionCache: DraftSessionCache | undefined;
}

const cache: DraftSessionCache = global.draftSessionCache || {
  sessions: new Map<string, DraftSessionRecord>(),
};

if (!global.draftSessionCache) {
  global.draftSessionCache = cache;
}

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [draftId, session] of cache.sessions.entries()) {
    if (session.expiresAt <= now) {
      cache.sessions.delete(draftId);
    }
  }
}

async function getDraftModel() {
  try {
    const { connectToDatabase } = await import("@/lib/db/mongodb");
    await connectToDatabase();
    return (await import("@/lib/models/DraftSession")).default;
  } catch {
    return null;
  }
}

export async function createDraftSession(state: DraftState): Promise<string> {
  pruneExpiredSessions();

  const draftId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const DraftSession = await getDraftModel();

  if (DraftSession) {
    await DraftSession.create({
      draftId,
      state,
      expiresAt,
    });
    return draftId;
  }

  cache.sessions.set(draftId, {
    state,
    expiresAt: expiresAt.getTime(),
  });

  return draftId;
}

export async function getDraftSession(draftId: string): Promise<DraftState | null> {
  pruneExpiredSessions();

  const DraftSession = await getDraftModel();
  if (DraftSession) {
    const session = await DraftSession.findOne({ draftId }).lean();
    if (!session) {
      return null;
    }

    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      await DraftSession.deleteOne({ draftId });
      return null;
    }

    return session.state as DraftState;
  }

  return cache.sessions.get(draftId)?.state || null;
}

export async function updateDraftSession(draftId: string, state: DraftState): Promise<boolean> {
  pruneExpiredSessions();

  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const DraftSession = await getDraftModel();

  if (DraftSession) {
    const result = await DraftSession.updateOne(
      { draftId },
      {
        $set: {
          state,
          expiresAt,
        },
      }
    );

    return result.matchedCount > 0;
  }

  if (!cache.sessions.has(draftId)) {
    return false;
  }

  cache.sessions.set(draftId, {
    state,
    expiresAt: expiresAt.getTime(),
  });

  return true;
}
