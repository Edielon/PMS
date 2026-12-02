import { describe, it, expect } from 'vitest';
import { toValidationCsv, VALIDATION_HEADER } from '../../src/lib/cpm/validationCsv.js';
import { computeCPM } from '../../src/lib/cpm/cpm.js';
import { makeCalendar } from '../../src/lib/cpm/calendar.js';

const fs = (activityId) => ({ activityId, type: 'FS', lagWd: 0 });
const acts = [
  { id: 'A', name: 'Surface prep', durationWd: 3, predecessors: [] },
  { id: 'B', name: 'Epoxy injection', durationWd: 2, predecessors: [fs('A')] },
  { id: 'C', name: 'Column jacketing, L3', durationWd: 6, predecessors: [fs('A')] },
  { id: 'D', name: 'Epoxy curing', durationWd: 1, predecessors: [fs('B')] },
  { id: 'E', name: 'Finishing', durationWd: 2, predecessors: [fs('C'), fs('D')] },
];
const cpm = computeCPM({ activities: acts, calendar: makeCalendar({}), projectStart: '2026-03-02' });
const lines = toValidationCsv(cpm, acts).trim().split('\n');

describe('toValidationCsv', () => {
  it('writes the header', () => {
    expect(lines[0]).toBe(VALIDATION_HEADER);
    expect(VALIDATION_HEADER).toBe('ID,Name,Duration (wd),Predecessors,ES,EF,LS,LF,TF,FF,Critical,ES date,EF date,LS date,LF date');
  });
  it('writes one row per activity with the CPM values', () => {
    expect(lines.length).toBe(6);
    expect(lines[2].startsWith('B,Epoxy injection,2,A FS+0,3,5,6,8,3,0,No,')).toBe(true);
    expect(lines[1].startsWith('A,Surface prep,3,,0,3,0,3,0,0,Yes,2026-03-02,2026-03-04,')).toBe(true);
  });
  it('quotes names that contain commas', () => {
    expect(lines[3].startsWith('C,"Column jacketing, L3",6,A FS+0,3,9,3,9,0,0,Yes,')).toBe(true);
  });
});
