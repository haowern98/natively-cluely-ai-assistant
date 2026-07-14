import { DatabaseManager } from '../db/DatabaseManager';
import {
  isCandidateProfileQuestion,
  profileFactsReady,
  selectManualProfileEvidence,
  type StructuredJobFacts,
  type StructuredProfileFacts,
} from '../llm/manualProfileIntelligence';
import { buildProfileJitPrompt } from '../llm/ProfileJitPromptBuilder';

type ProfileKind = 'resume' | 'jd';
type StoredProfile = {
  version: 1;
  resume?: { fileName: string; facts: StructuredProfileFacts; sourceText?: string };
  jd?: { fileName: string; facts: StructuredJobFacts; sourceText?: string };
};

const MAX_PROFILE_SOURCE_CHARS = 8_000;

const section = (text: string, names: string[]): string[] => {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const start = lines.findIndex(line => names.some(name => new RegExp(`^${name}\\b`, 'i').test(line)));
  if (start < 0) return [];
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^(experience|employment|work history|projects?|education|skills?|technical skills|requirements|responsibilities|qualifications|about|benefits)\b/i.test(line)) break;
    out.push(line.replace(/^[•*\-]\s*/, ''));
  }
  return out;
};

const unique = (items: string[], limit: number) => [...new Set(items.map(item => item.trim()).filter(Boolean))].slice(0, limit);

const resumeFacts = (text: string): StructuredProfileFacts => {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const name = lines.find(line => /^[A-Z][a-z]+(?: [A-Z][a-z.'-]+){1,3}$/.test(line));
  const skills = unique(section(text, ['skills', 'technical skills']).flatMap(line => line.split(/[,|•]/)), 40);
  const experienceLines = section(text, ['experience', 'employment', 'work history']);
  const projectLines = section(text, ['projects']);
  const educationLines = section(text, ['education']);
  return {
    ...(name ? { identity: { name } } : {}),
    ...(skills.length ? { skills } : {}),
    ...(experienceLines.length ? { experience: experienceLines.slice(0, 12).map(role => ({ role })) } : {}),
    ...(projectLines.length ? { projects: projectLines.slice(0, 12).map(name => ({ name })) } : {}),
    ...(educationLines.length ? { education: educationLines.slice(0, 8).map(institution => ({ institution })) } : {}),
  };
};

const jobFacts = (text: string): StructuredJobFacts => {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const title = lines.find(line => /^(job title|position|role)\s*:/i.test(line))?.replace(/^[^:]+:\s*/, '') || lines[0] || '';
  const company = lines.find(line => /^company\s*:/i.test(line))?.replace(/^company\s*:\s*/i, '') || '';
  const requirements = section(text, ['requirements', 'qualifications', 'what you bring']);
  const responsibilities = section(text, ['responsibilities', 'what you will do']);
  const technologies = unique([...requirements, ...responsibilities].flatMap(line => line.split(/[,|•]/)), 40);
  return {
    ...(title ? { title } : {}),
    ...(company ? { company } : {}),
    ...(requirements.length ? { requirements: requirements.slice(0, 30) } : {}),
    ...(responsibilities.length ? { responsibilities: responsibilities.slice(0, 30) } : {}),
    ...(technologies.length ? { technologies } : {}),
  };
};

export class LocalProfileService {
  public readonly isLocalProfileService = true;
  public activeResume: { structured_data: StructuredProfileFacts } | null = null;
  public activeJD: { structured_data: StructuredJobFacts } | null = null;
  private knowledgeMode = false;
  private stored: StoredProfile = { version: 1 };

  constructor(private readonly database: DatabaseManager) {
    this.load();
  }

  private load(): void {
    const db = this.database.getDb();
    if (!db) return;
    try {
      const row = db.prepare('SELECT structured_json FROM user_profile WHERE id = 1').get() as { structured_json?: string } | undefined;
      const stored = row?.structured_json ? JSON.parse(row.structured_json) : null;
      if (stored?.version !== 1) return;
      this.stored = stored;
      this.activeResume = stored.resume ? { structured_data: stored.resume.facts } : null;
      this.activeJD = stored.jd ? { structured_data: stored.jd.facts } : null;
    } catch (error: any) {
      console.warn('[LocalProfileService] Could not load local profile:', error?.message);
    }
  }

  private save(): void {
    const db = this.database.getDb();
    if (!db) throw new Error('Profile database is unavailable');
    db.prepare(`INSERT INTO user_profile (id, structured_json, compact_persona)
      VALUES (1, ?, '')
      ON CONFLICT(id) DO UPDATE SET structured_json = excluded.structured_json`)
      .run(JSON.stringify(this.stored));
  }

  public ingestText(kind: ProfileKind, fileName: string, text: string): { success: boolean } {
    const content = text.trim();
    if (!content) return { success: false };
    if (kind === 'resume') {
      const facts = resumeFacts(content);
      if (!profileFactsReady(facts)) throw new Error('Could not find usable resume details in this file.');
      this.stored.resume = { fileName, facts, sourceText: content.slice(0, MAX_PROFILE_SOURCE_CHARS) };
      this.activeResume = { structured_data: facts };
    } else {
      const facts = jobFacts(content);
      if (!facts.title && !facts.requirements && !facts.responsibilities) throw new Error('Could not find usable job description details in this file.');
      this.stored.jd = { fileName, facts, sourceText: content.slice(0, MAX_PROFILE_SOURCE_CHARS) };
      this.activeJD = { structured_data: facts };
    }
    this.save();
    return { success: true };
  }

  public deleteDocumentsByType(kind: ProfileKind): void {
    if (kind === 'resume') this.stored.resume = undefined;
    else this.stored.jd = undefined;
    this.activeResume = this.stored.resume ? { structured_data: this.stored.resume.facts } : null;
    this.activeJD = this.stored.jd ? { structured_data: this.stored.jd.facts } : null;
    this.save();
  }

  public getStatus() {
    const resume = this.activeResume?.structured_data;
    const experience = Array.isArray(resume?.experience) ? resume.experience : [];
    return {
      hasResume: Boolean(resume),
      activeMode: this.knowledgeMode,
      resumeSummary: {
        name: resume?.identity?.name,
        role: (experience[0] as any)?.role,
        totalExperienceYears: undefined as number | undefined,
      },
    };
  }

  public getProfileData() {
    return {
      hasActiveResume: Boolean(this.activeResume),
      hasActiveJD: Boolean(this.activeJD),
      activeResume: this.activeResume?.structured_data ?? null,
      activeJD: this.activeJD?.structured_data ?? null,
    };
  }

  public setKnowledgeMode(enabled: boolean): void { this.knowledgeMode = enabled; }
  public isKnowledgeMode(): boolean { return this.knowledgeMode; }
  public feedForDepthScoring(): void { /* local profiles do not score conversation depth */ }
  public setCustomNotes(): void { /* notes are already injected by LLMHelper */ }

  public async processQuestion(question: string): Promise<{ contextBlock?: string; factualRecall?: boolean } | null> {
    if (!this.knowledgeMode || !this.activeResume) return null;
    const asksJd = /\b(job description|the role|position|company|requirements?|responsibilit(?:y|ies)|have you read)\b/i.test(question);
    const asksProfile = isCandidateProfileQuestion(question) || /\bwhere (?:are|am) (?:you|i) from\b/i.test(question);
    const resumeSource = this.stored.resume?.sourceText;
    const jdSource = this.stored.jd?.sourceText;
    if ((asksProfile || (asksJd && jdSource)) && (resumeSource || jdSource)) {
      const sources = [
        resumeSource ? `<resume_source>\n${resumeSource}\n</resume_source>` : '',
        asksJd && jdSource ? `<job_description_source>\n${jdSource}\n</job_description_source>` : '',
      ].filter(Boolean).join('\n\n');
      return {
        contextBlock: `<local_profile_sources>\n${sources}\n</local_profile_sources>\n<profile_answer_rules>Answer as the candidate using only the local profile sources. If a requested fact is absent, say that it is not in the provided profile; never invent a fact or use placeholder text such as [your hometown].</profile_answer_rules>`,
        factualRecall: true,
      };
    }
    const evidence = selectManualProfileEvidence({
      question,
      profile: this.activeResume.structured_data,
      jobDescription: this.activeJD?.structured_data,
      source: 'manual_input',
    });
    if (!evidence) return null;
    return {
      contextBlock: buildProfileJitPrompt({
        question,
        answerType: evidence.answerType,
        answerShape: evidence.answerShape,
        sourceOwner: evidence.sourceOwner,
        evidence,
        maxAnswerWords: 90,
      }).userPrompt,
      factualRecall: true,
    };
  }
}
