/* Types for export-mm4p-definition.mjs (imported by tests). */
export type ExportedQuestion = {
  field: string; id: string; part: string; prompt: string; type: string; role: 'score' | 'context' | 'safety';
  category?: string; direction?: string; anchors?: Record<string, string>;
  options?: { code: string; label: string; score?: number; exclusive?: boolean; withText?: boolean }[];
  max?: number; min?: number; max_value?: number; count_score?: string;
  visible_if?: { field: string; op: string; value: number };
};
export declare const definition: {
  code: string; legacy_code: string; version_label: string; algorithm_version: string; title: string;
  score_family: string; questions: ExportedQuestion[]; [key: string]: unknown;
};
