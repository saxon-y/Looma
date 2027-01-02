import type { AppLocale, DiagramType } from '@looma/shared';
import type { SketchRecognitionOutput } from '../services/sketch-vision.js';

export interface MailJobData {
  to: string;
  subject: string;
  text: string;
}

export interface SketchJobData {
  actorId: string;
  source?: 'image' | 'text';
  imageDataUrl?: string;
  content?: string;
  hint?: string;
  detailLevel?: 'auto' | 'high';
  locale?: AppLocale;
  diagramType?: DiagramType;
  workspaceType?: 'personal' | 'organization';
  workspaceId?: string;
}

export type SketchJobResult = SketchRecognitionOutput;

export interface SketchJobStatus {
  jobId: string;
  status: 'queued' | 'active' | 'completed' | 'failed' | 'missing';
  result?: SketchJobResult;
  error?: { code: string; message: string };
}
