import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AgentTurn } from '../../fixtures/agentTurns';
import { AGENT_TURNS } from '../../fixtures/agentTurns';

const ROOT = join(import.meta.dir, '../..');

describe('committed fixture integrity', () => {
  test('agent-turns.jsonl stays in sync with the agentTurns module', () => {
    const raw = readFileSync(join(ROOT, 'fixtures/agent-turns.jsonl'), 'utf8');
    const lines = raw.trim().split('\n');
    expect(lines.length).toBe(AGENT_TURNS.length);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const turn = AGENT_TURNS[i];
      expect(line).toBeDefined();
      expect(turn).toBeDefined();
      if (line === undefined || turn === undefined) {
        throw new Error('unreachable line or turn');
      }
      const parsed = JSON.parse(line) as AgentTurn;
      expect(parsed).toEqual(turn);
    }
  });

  test('the agent-turn corpus has canonical ZWNJ where the fixtures claim it', () => {
    const u2 = AGENT_TURNS.find((turn) => turn.id === 'u2');
    expect(u2?.content.includes('\u200C')).toBe(true);
    const t2 = AGENT_TURNS.find((turn) => turn.id === 't2');
    expect(t2?.toolCall?.argumentsJson).toBe('{"city":"بندرعباس","unit":"سانتی\u200Cگراد"}');
  });
});
