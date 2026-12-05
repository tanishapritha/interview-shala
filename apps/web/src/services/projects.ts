import { apiFetch } from '@/lib/api';
import type {
  InterviewProject,
  LiveKitTokenResponse,
  PracticeSession,
  PreparationPlan,
  PreparationRound,
  QuickStartPayload,
  Weakness,
} from '@/types';

function authHeaders(anonymousId: string | null, token?: string | null) {
  return { anonymousId, ...(token !== undefined ? { token } : {}) };
}

export interface CurrentUser {
  id: string;
  email: string | null;
  displayName: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export async function getCurrentUser(token: string): Promise<CurrentUser> {
  return apiFetch('/api/v1/auth/me', { token });
}

export async function migrateAnonymousSession(anonymousId: string, token: string): Promise<void> {
  await apiFetch('/api/v1/auth/migrate', {
    method: 'POST',
    body: { anonymousSessionId: anonymousId },
    token,
  });
}

export async function createAnonymousSession(): Promise<{ anonymousId: string }> {
  const data = await apiFetch<{ sessionId: string }>('/api/v1/auth/anonymous', {
    method: 'POST',
  });
  return { anonymousId: data.sessionId };
}

export async function quickStart(
  payload: QuickStartPayload,
  anonymousId: string | null,
  token?: string | null,
): Promise<{ project: InterviewProject; plan: PreparationPlan }> {
  return apiFetch('/api/v1/projects/quick-start', {
    method: 'POST',
    body: payload,
    ...authHeaders(anonymousId, token),
  });
}

export async function getProject(id: string, anonymousId: string | null, token?: string | null): Promise<InterviewProject> {
  return apiFetch(`/api/v1/projects/${id}`, authHeaders(anonymousId, token));
}

export async function getPlan(projectId: string, anonymousId: string | null, token?: string | null): Promise<PreparationPlan> {
  return apiFetch(`/api/v1/projects/${projectId}/plan`, authHeaders(anonymousId, token));
}

export async function getRound(roundId: string, anonymousId: string | null, token?: string | null): Promise<PreparationRound> {
  return apiFetch(`/api/v1/rounds/${roundId}`, authHeaders(anonymousId, token));
}

export async function listWeaknesses(projectId: string, anonymousId: string | null, token?: string | null): Promise<Weakness[]> {
  return apiFetch(`/api/v1/weaknesses/project/${projectId}`, authHeaders(anonymousId, token));
}

export async function createSession(projectId: string, roundId: string | undefined, roundType: string, anonymousId: string | null, token?: string | null): Promise<PracticeSession> {
  return apiFetch('/api/v1/sessions', {
    method: 'POST',
    body: { projectId, ...(roundId ? { roundId } : {}), roundType },
    ...authHeaders(anonymousId, token),
  });
}

export async function getLiveKitToken(sessionId: string, anonymousId: string | null, token?: string | null): Promise<LiveKitTokenResponse> {
  return apiFetch(`/api/v1/sessions/${sessionId}/token`, {
    method: 'POST',
    ...authHeaders(anonymousId, token),
  });
}

export async function waitForTranscriptFinalization(
  sessionId: string,
  token: string,
  timeoutMs = 30_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const status = await apiFetch<{ workerFinalized: boolean }>(
      `/api/v1/sessions/${sessionId}/transcript-status`,
      { token },
    );
    if (status.workerFinalized) return;
    await new Promise((resolve) => window.setTimeout(resolve, 500));
  }
  throw new Error(
    'The voice worker is still saving the transcript. Your session has not been completed. Please retry in a moment.',
  );
}

export async function completeSession(
  sessionId: string,
  payload: { durationSeconds: number; questionsCompleted?: number },
  anonymousId: string | null,
  token?: string | null,
): Promise<PracticeSession> {
  return apiFetch(`/api/v1/sessions/${sessionId}/complete`, {
    method: 'POST',
    body: payload,
    ...authHeaders(anonymousId, token),
  });
}

export async function listSessions(projectId: string, anonymousId: string | null, token?: string | null): Promise<PracticeSession[]> {
  return apiFetch(`/api/v1/sessions?project_id=${projectId}`, authHeaders(anonymousId, token));
}
