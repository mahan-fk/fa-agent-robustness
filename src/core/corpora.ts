/**
 * The three committed corpora used for token-tax measurement: the sentence
 * corpus, the weather tool schema, and the agent-turn JSONL lines. Bench,
 * CLI, and tests all build corpora through this single module so every
 * consumer measures the exact same bytes.
 */

import { AGENT_TURNS } from '../../fixtures/agentTurns';
import { SENTENCES } from '../../fixtures/sentences';
import { WEATHER_TOOL } from '../../fixtures/toolSchema';

export const CORPUS_NAMES = ['text', 'schema', 'agentTurns'] as const;

export type CorpusName = (typeof CORPUS_NAMES)[number];

export function corpusText(name: CorpusName): string {
  if (name === 'text') {
    return SENTENCES.join('\n');
  }
  if (name === 'schema') {
    return JSON.stringify(WEATHER_TOOL);
  }
  return AGENT_TURNS.map((turn) => JSON.stringify(turn)).join('\n');
}
