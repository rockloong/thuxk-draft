import { PERIODS, type PreparedSection, type Solution, type SolverInput, type SolverMessage } from './model';

export function metrics(occupancy: number[], termWeeks: number) {
  let early = 0;
  let variance = 0;
  for (let week = 0; week < termWeeks; week++) {
    const daily = new Array<number>(7).fill(0);
    for (let day = 0; day < 7; day++) {
      for (let period = 0; period < 6; period++) {
        if (occupancy[day * 6 + period] & (1 << week)) {
          daily[day] += PERIODS[period][2];
          if (period === 0) early++;
        }
      }
    }
    const average = daily.reduce((a, b) => a + b, 0) / 7;
    variance += daily.reduce((sum, minutes) => sum + ((minutes - average) / 60) ** 2, 0) / 7;
  }
  return { early, variance: variance / termWeeks };
}

export function solve(input: SolverInput, emit: (message: SolverMessage) => void): void {
  const occupied = new Array<number>(42).fill(0);
  let count = 0;
  let visited = 0;
  let batch: Solution[] = [];
  const add = (s: PreparedSection) => s.occupancy.forEach((mask, i) => { occupied[i] |= mask; });
  const selected: PreparedSection[] = [];
  let conflictPairs = 0;
  const pairCount = (s: PreparedSection) => selected.filter(other => s.occupancy.some((mask, i) => (mask & other.occupancy[i]) !== 0)).length;
  for (const fixed of input.fixed) {
    conflictPairs += pairCount(fixed);
    selected.push(fixed);
    add(fixed);
  }
  const order = input.groups.map((options, index) => ({ options, index })).sort((a, b) => a.options.length - b.options.length);
  const choices: number[] = new Array(input.groups.length);
  function search(depth: number) {
    if (depth === order.length) {
      batch.push({ choices: [...choices], conflictPairs, ...metrics(occupied, input.weeks) });
      count++;
      if (batch.length === 512) { emit({ type: 'solutions', solutions: batch }); batch = []; }
      return;
    }
    const group = order[depth];
    for (let i = 0; i < group.options.length; i++) {
      visited++;
      if (visited % 8192 === 0) emit({ type: 'progress', visited, found: count });
      const section = group.options[i];
      const addedPairs = pairCount(section);
      conflictPairs += addedPairs;
      selected.push(section);
      const previous = occupied.slice();
      add(section);
      choices[group.index] = i;
      search(depth + 1);
      selected.pop();
      conflictPairs -= addedPairs;
      for (let slot = 0; slot < 42; slot++) occupied[slot] = previous[slot];
    }
  }
  search(0);
  if (batch.length) emit({ type: 'solutions', solutions: batch });
  emit({ type: 'done', count, visited });
}
