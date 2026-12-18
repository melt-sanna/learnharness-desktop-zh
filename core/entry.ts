/** Modified 2026-12-18. Preserve the paired adapter's synchronous ABI. */
import {buildAnswer, CONFIDENCE_STOPS, normalizeQuizType, questionDisplayOptions, questionNeedsReveal, resolveCorrect} from './src/core/question-core.ts'
import {parseAskInput, parseExplainInput, parseQuizInput} from './src/core/tool-parts.ts'
import {activeProblemOf, activeProblemOccurrenceOf, pendingQuestionOf, pluginQuestionCallsOf} from './src/core/native-messages.ts'
import {toolQuestionKind} from './src/core/pending.ts'
import {derivePlanStatuses} from './src/core/contracts/plan.ts'
import {projectView} from './src/core/view.ts'
import {sideEntryPoints, sideSegmentId} from './src/core/side-chat.ts'
import {answerForPresentation} from './src/core/answer-presentation.ts'

export function loadCore(root: string) {
  // The old caller passes a server root. All code is now linked at build time.
  return {
    BoQ: buildAnswer,
    c0r: answerForPresentation,
    D_k: parseAskInput,
    D0N: activeProblemOf,
    FGG: questionDisplayOptions,
    HB: parseExplainInput,
    koD: activeProblemOccurrenceOf,
    NAP: pendingQuestionOf,
    p68: toolQuestionKind,
    PEM: questionNeedsReveal,
    ppT: CONFIDENCE_STOPS,
    RJp: derivePlanStatuses,
    Tig: resolveCorrect,
    vSd: projectView,
    vTJ: sideEntryPoints,
    W9z: sideSegmentId,
    xpR: parseQuizInput,
    yfB: pluginQuestionCallsOf,
    zTY: normalizeQuizType
  }
}

