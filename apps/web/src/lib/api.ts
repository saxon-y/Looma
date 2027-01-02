import type {
  Actor,
  AiModelDTO,
  AiModelProvider,
  AiStatusDTO,
  BillingContextDTO,
  CommentMessageDTO,
  CommentThreadDTO,
  DiagramType,
  DocumentDetailDTO,
  DocumentSummaryDTO,
  FlowEdgeModel,
  FlowNodeModel,
  LinkPermission,
  MemberRole,
  NormalizedSketchResult,
  OrganizationDetailDTO,
  OrganizationInviteDTO,
  OrganizationSummaryDTO,
  VersionSnapshotDTO,
  WorkspaceSummaryDTO,
  WorkspaceType,
} from '@looma/shared';
import { currentLocale } from '../i18n';

const GUEST_TOKEN_KEY = 'looma_guest_token';

export function getStoredGuestToken(): string | null {
  try {
    return localStorage.getItem(GUEST_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredGuestToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(GUEST_TOKEN_KEY, token);
    else localStorage.removeItem(GUEST_TOKEN_KEY);
  } catch {
    // ignore storage restriction
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  const guestToken = getStoredGuestToken();
  if (guestToken && !headers.has('authorization')) {
    headers.set('authorization', `Bearer ${guestToken}`);
  }
  if (!headers.has('accept-language')) {
    headers.set('accept-language', currentLocale());
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'include',
  });

  const json = (await res.json().catch(() => ({}))) as {
    data?: T;
    error?: { code?: string; message?: string };
  };

  if (!res.ok) {
    throw new ApiError(
      res.status,
      json.error?.code || 'REQUEST_FAILED',
      json.error?.message || `REQUEST_FAILED`,
    );
  }
  return json.data as T;
}

function withShareToken(path: string, shareToken?: string | null): string {
  if (!shareToken) return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}shareToken=${encodeURIComponent(shareToken)}`;
}

export const api = {
  getMe: () =>
    request<{
      actor: Actor | null;
      googleConfigured: boolean;
      googleClientId: string | null;
    }>('/api/auth/me'),

  issueCaptcha: () =>
    request<{ id: string; image: string }>('/api/auth/captcha', { method: 'POST' }),

  sendEmailCode: (body: { email: string; captchaId: string; captchaCode: string }) =>
    request<{ sent: boolean; devCode?: string }>('/api/auth/email-code', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (
    body:
      | { mode: 'otp'; email: string; code: string; password?: string }
      | {
          mode: 'password';
          email: string;
          password: string;
          captchaId?: string;
          captchaCode: string;
        },
  ) =>
    request<{ actor: Actor }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  loginGuest: (nickname: string) =>
    request<{ actor: Actor; token: string }>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ nickname }),
    }),

  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  listDocuments: (
    tab: string,
    q?: string,
    workspace?: { type: WorkspaceType; id?: string },
  ) => {
    const params = new URLSearchParams({ tab });
    if (q) params.set('q', q);
    if (workspace?.type === 'organization' && workspace.id) {
      params.set('workspaceType', 'organization');
      params.set('workspaceId', workspace.id);
    }
    return request<DocumentSummaryDTO[]>(`/api/documents?${params.toString()}`);
  },

  createDocument: (body: {
    title?: string;
    template?: 'blank' | 'registration-demo';
    diagramType?: DiagramType;
    workspaceType?: WorkspaceType;
    workspaceId?: string;
    initialDiagram?: { nodes: FlowNodeModel[]; edges: FlowEdgeModel[] };
  }) =>
    request<{ id: string; linkToken: string }>('/api/documents', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  sketchToFlowchart: (
    body: {
      imageDataUrl: string;
      docId?: string;
      shareToken?: string | null;
      workspaceType?: WorkspaceType;
      workspaceId?: string;
      hint?: string;
      detailLevel?: 'auto' | 'high';
      diagramType?: DiagramType;
    },
    signal?: AbortSignal,
  ) =>
    request<
      | (NormalizedSketchResult & { model: string })
      | { jobId: string; status: 'queued' | 'active' }
    >('/api/ai/sketch-to-flowchart', {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    }),

  generateFlowchart: (
    body:
      | {
          source: 'image';
          imageDataUrl: string;
          docId?: string;
          shareToken?: string | null;
          workspaceType?: WorkspaceType;
          workspaceId?: string;
          hint?: string;
          detailLevel?: 'auto' | 'high';
          diagramType?: DiagramType;
        }
      | {
          source: 'text';
          content: string;
          docId?: string;
          shareToken?: string | null;
          workspaceType?: WorkspaceType;
          workspaceId?: string;
          hint?: string;
          diagramType?: DiagramType;
        },
    signal?: AbortSignal,
  ) =>
    request<
      | (NormalizedSketchResult & { model: string })
      | { jobId: string; status: 'queued' | 'active' }
    >('/api/ai/generate-flowchart', {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    }),

  getAiStatus: () => request<AiStatusDTO>('/api/ai/status'),

  listWorkspaces: () =>
    request<{
      billing: BillingContextDTO;
      workspaces: WorkspaceSummaryDTO[];
    }>('/api/workspaces'),

  createOrganization: (body: { name: string }) =>
    request<OrganizationSummaryDTO>('/api/organizations', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getOrganization: (id: string) =>
    request<OrganizationDetailDTO>(`/api/organizations/${id}`),

  updateOrganization: (id: string, body: { name: string }) =>
    request<OrganizationSummaryDTO>(`/api/organizations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  inviteOrganizationMember: (
    id: string,
    body: { email: string; role?: 'admin' | 'member' },
  ) =>
    request<OrganizationInviteDTO>(`/api/organizations/${id}/invites`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  revokeOrganizationInvite: (id: string, inviteId: string) =>
    request<{ ok: boolean }>(`/api/organizations/${id}/invites/${inviteId}`, {
      method: 'DELETE',
    }),

  updateOrganizationMember: (
    id: string,
    userId: string,
    body: { role: 'admin' | 'member' },
  ) =>
    request<{ ok: boolean }>(`/api/organizations/${id}/members/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  removeOrganizationMember: (id: string, userId: string) =>
    request<{ ok: boolean }>(`/api/organizations/${id}/members/${userId}`, {
      method: 'DELETE',
    }),

  getInvite: (token: string) =>
    request<{
      orgId: string;
      orgName: string;
      email: string;
      role: 'admin' | 'member';
      expiresAt: string;
      accepted: boolean;
    }>(`/api/invites/${encodeURIComponent(token)}`),

  acceptInvite: (token: string) =>
    request<OrganizationSummaryDTO>(
      `/api/invites/${encodeURIComponent(token)}/accept`,
      { method: 'POST' },
    ),

  listAiModels: () => request<AiModelDTO[]>('/api/settings/ai-models'),

  createAiModel: (body: {
    name: string;
    provider: AiModelProvider;
    apiBaseUrl: string;
    modelId: string;
    apiKey: string;
  }) =>
    request<AiModelDTO>('/api/settings/ai-models', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateAiModel: (
    id: string,
    body: {
      name?: string;
      provider?: AiModelProvider;
      apiBaseUrl?: string;
      modelId?: string;
      apiKey?: string;
    },
  ) =>
    request<AiModelDTO>(`/api/settings/ai-models/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteAiModel: (id: string) =>
    request<{ ok: boolean }>(`/api/settings/ai-models/${id}`, { method: 'DELETE' }),

  enableAiModel: (id: string) =>
    request<AiModelDTO>(`/api/settings/ai-models/${id}/enable`, { method: 'POST' }),

  disableAiModel: (id: string) =>
    request<AiModelDTO>(`/api/settings/ai-models/${id}/disable`, { method: 'POST' }),

  setPrimaryAiModel: (id: string) =>
    request<AiModelDTO>(`/api/settings/ai-models/${id}/primary`, { method: 'POST' }),

  getSketchJob: (jobId: string, signal?: AbortSignal) =>
    request<{
      jobId: string;
      status: 'queued' | 'active' | 'completed' | 'failed' | 'missing';
      result?: NormalizedSketchResult & { model: string };
      error?: { code: string; message: string };
    }>(`/api/ai/jobs/${encodeURIComponent(jobId)}`, { signal }),

  getDocument: (id: string, shareToken?: string | null) =>
    request<DocumentDetailDTO>(withShareToken(`/api/documents/${id}`, shareToken)),

  updateDocument: (
    id: string,
    body: { title?: string; thumbnailSvg?: string | null },
    shareToken?: string | null,
  ) =>
    request<{ id: string; title: string }>(
      withShareToken(`/api/documents/${id}`, shareToken),
      { method: 'PATCH', body: JSON.stringify(body) },
    ),

  duplicateDocument: (id: string, shareToken?: string | null) =>
    request<{ id: string }>(
      withShareToken(`/api/documents/${id}/duplicate`, shareToken),
      { method: 'POST' },
    ),

  trashDocument: (id: string) =>
    request<{ ok: boolean }>(`/api/documents/${id}`, { method: 'DELETE' }),

  restoreDocument: (id: string) =>
    request<{ ok: boolean }>(`/api/documents/${id}/restore`, { method: 'POST' }),

  permanentDeleteDocument: (id: string) =>
    request<{ ok: boolean }>(`/api/documents/${id}/permanent`, { method: 'DELETE' }),

  getShare: (id: string) =>
    request<{
      linkToken: string;
      linkPermission: LinkPermission;
      allowGuest: boolean;
      members: DocumentDetailDTO['members'];
    }>(`/api/documents/${id}/share`),

  updateShare: (
    id: string,
    body: {
      linkPermission?: LinkPermission;
      allowGuest?: boolean;
      regenerateToken?: boolean;
    },
  ) =>
    request<{
      linkToken: string;
      linkPermission: LinkPermission;
      allowGuest: boolean;
    }>(`/api/documents/${id}/share`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  inviteMember: (id: string, body: { email: string; role: MemberRole }) =>
    request<{
      userId: string;
      name: string;
      email: string;
      avatarColor: string;
      role: MemberRole;
    }>(`/api/documents/${id}/members`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  removeMember: (id: string, userId: string) =>
    request<{ ok: boolean }>(`/api/documents/${id}/members/${userId}`, {
      method: 'DELETE',
    }),

  listComments: (docId: string, shareToken?: string | null) =>
    request<CommentThreadDTO[]>(
      withShareToken(`/api/documents/${docId}/comments`, shareToken),
    ),

  createCommentThread: (
    docId: string,
    body: {
      anchorType: 'node' | 'canvas';
      targetNodeId?: string | null;
      anchorX: number;
      anchorY: number;
      content: string;
      mentions?: string[];
    },
    shareToken?: string | null,
  ) =>
    request<CommentThreadDTO>(
      withShareToken(`/api/documents/${docId}/comments`, shareToken),
      { method: 'POST', body: JSON.stringify(body) },
    ),

  replyComment: (
    threadId: string,
    body: { content: string; mentions?: string[] },
    shareToken?: string | null,
  ) =>
    request<CommentMessageDTO>(
      withShareToken(`/api/comments/${threadId}/messages`, shareToken),
      { method: 'POST', body: JSON.stringify(body) },
    ),

  editCommentMessage: (
    msgId: string,
    body: { content: string; mentions?: string[] },
  ) =>
    request<CommentMessageDTO>(`/api/comments/messages/${msgId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteCommentMessage: (msgId: string, shareToken?: string | null) =>
    request<{ ok: boolean; threadRemoved: boolean }>(
      withShareToken(`/api/comments/messages/${msgId}`, shareToken),
      { method: 'DELETE' },
    ),

  setCommentThreadStatus: (
    threadId: string,
    status: 'open' | 'resolved',
    shareToken?: string | null,
  ) =>
    request<{
      id: string;
      status: 'open' | 'resolved';
      resolvedBy: string | null;
      resolvedAt: string | null;
    }>(withShareToken(`/api/comments/${threadId}/status`, shareToken), {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  listVersions: (docId: string, shareToken?: string | null) =>
    request<VersionSnapshotDTO[]>(
      withShareToken(`/api/documents/${docId}/versions`, shareToken),
    ),

  createVersion: (docId: string, label: string, shareToken?: string | null) =>
    request<VersionSnapshotDTO>(
      withShareToken(`/api/documents/${docId}/versions`, shareToken),
      { method: 'POST', body: JSON.stringify({ label }) },
    ),

  previewVersion: (docId: string, verId: string, shareToken?: string | null) =>
    request<{
      id: string;
      label: string;
      createdAt: string;
      createdByName: string;
      nodeCount: number;
      edgeCount: number;
      previewSvg: string;
    }>(withShareToken(`/api/documents/${docId}/versions/${verId}/preview`, shareToken)),

  restoreVersion: (docId: string, verId: string, shareToken?: string | null) =>
    request<{ ok: boolean }>(
      withShareToken(`/api/documents/${docId}/versions/${verId}/restore`, shareToken),
      { method: 'POST' },
    ),
};
