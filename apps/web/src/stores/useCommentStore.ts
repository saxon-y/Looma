import { create } from 'zustand';
import type {
  CommentMessageDTO,
  CommentThreadDTO,
  RoomStatelessEvent,
} from '@looma/shared';
import { api } from '../lib/api';

interface CommentState {
  threads: CommentThreadDTO[];
  loading: boolean;
  loadComments: (docId: string, shareToken?: string | null) => Promise<void>;
  applyRoomEvent: (event: RoomStatelessEvent) => void;
  upsertThread: (thread: CommentThreadDTO) => void;
  addMessage: (threadId: string, message: CommentMessageDTO) => void;
  updateMessage: (threadId: string, message: CommentMessageDTO) => void;
  removeMessage: (threadId: string, messageId: string, threadRemoved: boolean) => void;
  updateStatus: (
    threadId: string,
    status: 'open' | 'resolved',
    resolvedBy: string | null,
    resolvedAt: string | null,
  ) => void;
  clear: () => void;
}

export const useCommentStore = create<CommentState>((set, get) => ({
  threads: [],
  loading: false,

  async loadComments(docId, shareToken) {
    set({ loading: true });
    try {
      const list = await api.listComments(docId, shareToken);
      set({ threads: list, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  upsertThread(thread) {
    set((state) => {
      const exists = state.threads.some((t) => t.id === thread.id);
      if (exists) {
        return {
          threads: state.threads.map((t) => (t.id === thread.id ? thread : t)),
        };
      }
      return { threads: [thread, ...state.threads] };
    });
  },

  addMessage(threadId, message) {
    set((state) => ({
      threads: state.threads
        .map((t) => {
          if (t.id !== threadId) return t;
          if (t.messages.some((m) => m.id === message.id)) return t;
          return {
            ...t,
            updatedAt: message.createdAt,
            messages: [...t.messages, message],
          };
        })
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        ),
    }));
  },

  updateMessage(threadId, message) {
    set((state) => ({
      threads: state.threads.map((t) =>
        t.id !== threadId
          ? t
          : {
              ...t,
              messages: t.messages.map((m) =>
                m.id === message.id ? message : m,
              ),
            },
      ),
    }));
  },

  removeMessage(threadId, messageId, threadRemoved) {
    set((state) => ({
      threads: threadRemoved
        ? state.threads.filter((t) => t.id !== threadId)
        : state.threads.map((t) =>
            t.id !== threadId
              ? t
              : {
                  ...t,
                  messages: t.messages.filter((m) => m.id !== messageId),
                },
          ),
    }));
  },

  updateStatus(threadId, status, resolvedBy, resolvedAt) {
    set((state) => ({
      threads: state.threads.map((t) =>
        t.id !== threadId
          ? t
          : { ...t, status, resolvedBy, resolvedAt },
      ),
    }));
  },

  applyRoomEvent(event) {
    const actions = get();
    switch (event.type) {
      case 'comment.thread_created':
        actions.upsertThread(event.thread);
        break;
      case 'comment.message_created':
        actions.addMessage(event.threadId, event.message);
        break;
      case 'comment.message_updated':
        actions.updateMessage(event.threadId, event.message);
        break;
      case 'comment.message_deleted':
        actions.removeMessage(event.threadId, event.messageId, event.threadRemoved);
        break;
      case 'comment.thread_status_changed':
        actions.updateStatus(
          event.threadId,
          event.status,
          event.resolvedBy,
          event.resolvedAt,
        );
        break;
    }
  },

  clear() {
    set({ threads: [], loading: false });
  },
}));
