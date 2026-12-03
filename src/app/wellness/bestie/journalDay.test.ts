import { describe, expect, it } from 'vitest';
import { journalDay, weekOf } from './journalDay';

const today = new Date(2026, 11, 2); // Wednesday 2 December 2026

describe('journalDay', () => {
  it('starts the week on Monday', () => {
    expect(weekOf(today)[0].getDate()).toBe(30);
    expect(weekOf(today)).toHaveLength(7);
  });

  it('names today with the day on one line and the date on the next', () => {
    expect(journalDay(today, 2, true, { done: 1, total: 4 })).toMatchObject({ tag: 'Today', dayName: 'Wednesday', dateLine: '2 December', note: '1 of 4 done today.', locked: false });
  });

  it('uses the live plan length for today’s note', () => {
    expect(journalDay(today, 2, true, { done: 2, total: 3 }).note).toBe('2 of 3 done today.');
  });

  it('locks a future day for a visitor, with the waitlist', () => {
    expect(journalDay(today, 3, false, null)).toMatchObject({ locked: true, tag: 'Tomorrow', lockedTitle: 'Thursday is for members', showWaitlist: true });
  });

  it('locks a future day for a member, without the waitlist', () => {
    expect(journalDay(today, 3, true, null)).toMatchObject({ locked: true, lockedTitle: 'Thursday is coming', showWaitlist: false });
  });

  it('tells a visitor when nothing was ticked on this device on a past day', () => {
    expect(journalDay(today, 1, false, null).note).toBe('Nothing ticked on this device that day.');
  });

  it('points a Member to her Journal when this device has no log for a past day', () => {
    expect(journalDay(today, 1, true, null).note).toBe('Your ticks for Tuesday are in Your Journal below.');
  });

  it('shows a past day’s count against that day’s own total', () => {
    expect(journalDay(today, 1, true, { done: 2, total: 5 }).note).toBe('Tuesday: 2 of 5 done.');
    expect(journalDay(today, 0, false, { done: 1, total: 3 }).note).toBe('Monday: 1 of 3 done.');
  });

  it('tags the other days', () => {
    expect(journalDay(today, 0, true, null).tag).toBe('Earlier this week');
    expect(journalDay(today, 1, true, null).tag).toBe('Yesterday');
    expect(journalDay(today, 4, true, null).tag).toBe('Later this week');
  });

  it('never puts a comma in the date line', () => {
    for (let i = 0; i < 7; i++) expect(journalDay(today, i, true, null).dateLine).not.toContain(',');
  });
});
