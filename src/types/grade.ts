export interface GradeCheckpoint {
  concept: string;
  passed: boolean;
  studentQuote: string;
  reason: string;
}

export interface SlangToExamBridgeItem {
  studentPhrase: string;
  textbookTerm: string;
  whyItMaps: string;
}

export interface GradeResult {
  transcript: string;
  detectedStyle: string;
  conceptScore: number;
  examReadinessScore: number;
  checkpoints: GradeCheckpoint[];
  slangToExamBridge: SlangToExamBridgeItem[];
  polishedAnswer: string;
  encouragement: string;
}
