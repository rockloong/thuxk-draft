import { solve } from './solver';
import type { SolverInput, SolverMessage } from './model';

const worker = self as unknown as { onmessage: (event: MessageEvent<SolverInput>) => void; postMessage: (message: SolverMessage) => void };
worker.onmessage = event => {
  try { solve(event.data, message => worker.postMessage(message)); }
  catch (error) { worker.postMessage({ type: 'error', message: error instanceof Error ? error.message : '计算中断，请减少候选班次后重试' }); }
};
