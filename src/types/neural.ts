export type LanguageCode = 'en' | 'es';

export type ProficiencyLevel = 'iniciante' | 'intermediario' | 'avancado';

export type FsrsRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export type InterferenceCategory =
  | 'fonetica'
  | 'estrutura'
  | 'falso_cognato'
  | 'vocabulario';

export type SimulatorTab = 'home' | 'auditory' | 'production' | 'fsrs' | 'diagnostics';

export type StudyTopicId = 'livre' | 'aeroporto' | 'trabalho' | 'cafe' | 'hotel' | 'saude';

export interface AuditoryKeyChunk {
  phrase: string;
  meaningPt: string;
  phoneticFocusPt: string;
}

export interface AuditoryScenario {
  id: string;
  language: LanguageCode;
  level: ProficiencyLevel;
  domain: string;
  situationTitlePt: string;
  settingBriefPt: string;
  speakerRolePt: string;
  nativeTranscript: string;
  keyChunks: AuditoryKeyChunk[];
  targetChunkUsed: string | null;
  createdAt: number;
}

export interface MissedAudioSegment {
  segment: string;
  reasonPt: string;
  phoneticTipPt: string;
}

export interface ExtractedCognitiveGap {
  chunk: string;
  contextPt: string;
  interferenceType: InterferenceCategory;
  explanationPt: string;
}

export interface AuditoryEvaluation {
  comprehensionScore: number;
  missedSegments: MissedAudioSegment[];
  extractedGaps: ExtractedCognitiveGap[];
  summaryFeedbackPt: string;
}

export interface ProductionAnchor {
  chunk: string;
  nuancePt: string;
}

export interface ProductionChallenge {
  id: string;
  language: LanguageCode;
  level: ProficiencyLevel;
  domain: string;
  problemTitlePt: string;
  problemBriefPt: string;
  counterpartPromptNative: string;
  anchors: ProductionAnchor[];
  targetChunkUsed: string | null;
  createdAt: number;
}

export interface AnchorCheckResult {
  chunk: string;
  usedProperly: boolean;
  notePt: string;
}

export interface L1InterferenceItem {
  userFragment: string;
  ptCausePt: string;
  nativeAlternative: string;
}

export interface ProductionEvaluation {
  naturalnessScore: number;
  anchorsEvaluation: AnchorCheckResult[];
  nativeRewrite: string;
  l1InterferenceAnalysis: L1InterferenceItem[];
  extractedGaps: ExtractedCognitiveGap[];
  coachDiagnosisPt: string;
}

export interface FsrsGapCard {
  id: string;
  language: LanguageCode;
  chunk: string;
  originContextPt: string;
  originDomain: string;
  interferenceType: InterferenceCategory;
  explanationPt: string;
  /** FSRS v4.5 Stability in days (time for R to drop from 1.0 to 0.9) */
  stability: number;
  /** FSRS v4.5 Difficulty in [1.0, 10.0] */
  difficulty: number;
  /** Scheduled interval in days */
  intervalDays: number;
  reps: number;
  lapses: number;
  createdAt: number;
  lastReviewedAt: number;
  nextReviewAt: number;
  lastRating?: FsrsRating;
}

export interface AuditorySessionRecord {
  id: string;
  language: LanguageCode;
  timestamp: number;
  domain: string;
  playbackSpeed: 0.8 | 1.0 | 1.2;
  listenCount: number;
  latencySec: number;
  comprehensionScore: number;
  decodedWordRatio: number;
}

export interface CorrectedErrorRecord {
  id: string;
  language: LanguageCode;
  timestamp: number;
  source: 'auditory' | 'production';
  domain: string;
  interferenceType: InterferenceCategory;
  originalInput: string;
  nativeForm: string;
  explanationPt: string;
  score: number;
}

export interface NeuralAppState {
  language: LanguageCode;
  level: ProficiencyLevel;
  fsrsQueue: FsrsGapCard[];
  auditoryHistory: AuditorySessionRecord[];
  correctedErrors: CorrectedErrorRecord[];
  naturalnessHistory: Array<{ timestamp: number; language: LanguageCode; score: number }>;
}
