import { LLMHelper } from '../LLMHelper';
import { buildSolveCodeMessage, SOLVE_CODE_PROMPT } from './prompts';
import { TINY_SOLVE_CODE_PROMPT } from './tinyPrompts';

export class SolveCodeLLM {
    constructor(private readonly llmHelper: LLMHelper) {}

    async *generateStream(
        imagePaths?: string[],
        questionContext?: string,
        questionSource?: 'screenshot' | 'transcript' | null,
        transcriptContext?: string,
    ): AsyncGenerator<string> {
        try {
            const message = buildSolveCodeMessage(
                questionContext ?? null,
                questionSource ?? null,
                transcriptContext ?? null,
            );
            const promptOverride = this.llmHelper.getPromptTier() === 'tiny'
                ? TINY_SOLVE_CODE_PROMPT
                : SOLVE_CODE_PROMPT;

            yield* this.llmHelper.streamChat(
                this.llmHelper.fitContextForCurrentModel(message),
                imagePaths,
                undefined,
                promptOverride,
            );
        } catch (error) {
            console.error('[SolveCodeLLM] Stream failed:', error);
            yield "I couldn't solve the coding screenshot. Make sure the problem and code are visible, then try again.";
        }
    }
}
