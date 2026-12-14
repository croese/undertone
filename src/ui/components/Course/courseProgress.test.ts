import { LESSONS } from '../../../content/curriculum';
import { DRILLS } from '../../../exercises/drills';
import { item, T0 } from '../../../test/srsFixtures';
import { countsAsDone, drillLevels, drillsOfLesson, lessonStatus } from './courseProgress';

describe('course progress', () => {
  it("gives a lesson's status from opened lessons and finished try-its", () => {
    const records = [{ lessonId: 'a', accuracy: 0.2, date: T0 }];
    expect(lessonStatus('a', {}, records)).toBe('done');
    expect(lessonStatus('b', { b: T0 }, records)).toBe('started');
    expect(lessonStatus('c', { b: T0 }, records)).toBe('new');
  });

  it('puts placed out between done and started', () => {
    const records = [{ lessonId: 'a', accuracy: 1, date: T0 }];
    expect(lessonStatus('a', {}, records, ['a'])).toBe('done');
    expect(lessonStatus('b', { b: T0 }, records, ['b'])).toBe('placed');
    expect(countsAsDone('placed')).toBe(true);
    expect(countsAsDone('started')).toBe(false);
  });

  it("finds a lesson's drills by book section", () => {
    const lesson = LESSONS.find((l) => l.id === 'pitch-and-the-staff');
    if (!lesson) throw new Error('missing lesson');
    expect(drillsOfLesson(lesson, DRILLS).map((d) => d.id)).toEqual([
      'notes.treble',
      'notes.bass',
      'notes.alto-tenor',
      'notes.all-clefs',
      'sight-reading.notes',
    ]);
  });

  it('gives every drill a level', () => {
    const drills = DRILLS.slice(0, 2);
    const first = drills[0];
    if (!first) throw new Error('no drills');
    const items = new Map([[`${first.id}/0/read`, item(first.id, 0, 'read', T0)]]);
    const levels = drillLevels(drills, items);
    expect(levels.get(first.id)).toBe('learning');
    expect(levels.get(drills[1]?.id ?? '')).toBe('new');
  });
});
