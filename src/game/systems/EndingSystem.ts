import { TOTAL_FRAGMENTS } from '../constants';
import {
  ENDING_DEFINITIONS,
  HIDDEN_ENDING_ECHO_REQ,
  type EndingDefinition,
} from '../data/narrative';
import type { EndingId, SaveData } from '../types';

export interface EndingEvaluation {
  availableEndings: EndingDefinition[];
  hiddenUnlocked: boolean;
  fragmentsCollected: number;
  fragmentsRequired: number;
  echoesDiscovered: number;
  echoesRequired: number;
}

/**
 * Pure, deterministic evaluator determining which campaign endings are unlocked
 * from the player's authoritative SaveData evidence and exploration progress.
 */
export function evaluateEndings(save: SaveData): EndingEvaluation {
  const fragmentsCollected = save.collectedFragments.length;
  const echoesDiscovered = save.discoveredEchoes.length;
  const hiddenUnlocked =
    fragmentsCollected >= TOTAL_FRAGMENTS && echoesDiscovered >= HIDDEN_ENDING_ECHO_REQ;

  const availableEndings: EndingDefinition[] = [
    ENDING_DEFINITIONS.awakening,
    ENDING_DEFINITIONS.silence,
  ];
  if (hiddenUnlocked) {
    availableEndings.push(ENDING_DEFINITIONS.afterlight);
  }

  return {
    availableEndings,
    hiddenUnlocked,
    fragmentsCollected,
    fragmentsRequired: TOTAL_FRAGMENTS,
    echoesDiscovered,
    echoesRequired: HIDDEN_ENDING_ECHO_REQ,
  };
}

export function getEndingDefinition(id: EndingId): EndingDefinition {
  return ENDING_DEFINITIONS[id];
}
