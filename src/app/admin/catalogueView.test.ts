import { describe, expect, it } from 'vitest'
import {
  REJECT_CHIPS, approveLabel, distanceLine, doneMessage, foundLine, pausedLine, photosPausedLine, priceLine,
  canUndoRun, trustedLine, runHeading, runLines, failedSourcesLine, SOURCE_NAMES, todayHours, toReviewLine, undoRunConfirm, undoRunResult, weekHours,
  placeRowLine, activityRowLine, eventRowLine, untilLine, contentRowLine, positionLine, runDay, nextMonthStart, groupHeading, NO_PHOTOS_LINE, NO_REVIEWS_LINE,
} from './catalogueView'

// 28 Nov 2026 is a Saturday.
const SAT_DUBAI_MORNING = '2026-11-28T02:00:00Z'
const SUN_DUBAI_EARLY = '2026-11-28T21:00:00Z' // 01:00 Sunday in Dubai

describe('REJECT_CHIPS', () => {
  it('has the eight reasons in order, with their words', () => {
    expect(REJECT_CHIPS).toEqual([
      { reason: 'not_women_friendly', label: 'Not women-friendly' },
      { reason: 'doesnt_feel_right', label: "Doesn't feel right" },
      { reason: 'too_far', label: 'Too far' },
      { reason: 'wrong_price', label: 'Wrong price' },
      { reason: 'closed', label: 'Closed' },
      { reason: 'duplicate', label: 'Already listed' },
      { reason: 'not_a_fit', label: 'Not a fit' },
      { reason: 'other', label: 'Other' },
    ])
  })
})

describe('toReviewLine', () => {
  it('says how many, or nothing', () => {
    expect(toReviewLine(0)).toBe('Nothing to review')
    expect(toReviewLine(1)).toBe('1 to review')
    expect(toReviewLine(14)).toBe('14 to review')
  })
})

describe('foundLine', () => {
  it('is null with no runs', () => expect(foundLine([])).toBeNull())
  it("names one run's weekday and date in Dubai", () => {
    expect(foundLine([{ startedAt: SAT_DUBAI_MORNING }])).toBe("Found by Saturday's sweep, 28 Nov")
  })
  it('uses the Dubai weekday, not the UTC one', () => {
    expect(foundLine([{ startedAt: SUN_DUBAI_EARLY }])).toBe("Found by Sunday's sweep, 29 Nov")
  })
  it('counts several', () => {
    const r = { startedAt: SAT_DUBAI_MORNING }
    expect(foundLine([r, r])).toBe('Found by the last 2 sweeps')
    expect(foundLine([r, r, r])).toBe('Found by the last 3 sweeps')
  })
})

describe('todayHours', () => {
  const now = new Date('2026-11-28T10:00:00Z') // Saturday, 14:00 in Dubai
  const sat = (oh: number, ch: number, om = 0, cm = 0) => ({ open: { day: 6, hour: oh, minute: om }, close: { day: 6, hour: ch, minute: cm } })

  it("reads today's period", () => {
    expect(todayHours({ periods: [{ open: { day: 1, hour: 9, minute: 0 }, close: { day: 1, hour: 10, minute: 0 } }, sat(7, 21)] }, now)).toBe('Open today 7:00–21:00')
  })
  it('keeps minutes', () => {
    expect(todayHours({ periods: [sat(7, 21, 30, 15)] }, now)).toBe('Open today 7:30–21:15')
  })
  it('joins several periods', () => {
    expect(todayHours({ periods: [sat(7, 12), sat(16, 21)] }, now)).toBe('Open today 7:00–12:00, 16:00–21:00')
  })
  it('says closed when nothing opens today', () => {
    expect(todayHours({ periods: [{ open: { day: 1, hour: 9, minute: 0 }, close: { day: 1, hour: 10, minute: 0 } }] }, now)).toBe('Closed today')
  })
  it('says open 24 hours for an open period with no close', () => {
    expect(todayHours({ periods: [{ open: { day: 0, hour: 0, minute: 0 } }] }, now)).toBe('Open 24 hours')
  })
  it('uses the Dubai day: 21:00 UTC Saturday is already Sunday', () => {
    const periods = [sat(7, 21), { open: { day: 0, hour: 8, minute: 0 }, close: { day: 0, hour: 9, minute: 0 } }]
    expect(todayHours({ periods }, new Date(SUN_DUBAI_EARLY))).toBe('Open today 8:00–9:00')
  })
  it('says midnight for a close at 0:00 the next day', () => {
    const p = { open: { day: 6, hour: 22, minute: 0 }, close: { day: 0, hour: 0, minute: 0 } }
    expect(todayHours({ periods: [p] }, now)).toBe('Open today 22:00–midnight')
  })
  it('says until for a period that opened yesterday and is the only one touching today', () => {
    const fri = { open: { day: 5, hour: 22, minute: 0 }, close: { day: 6, hour: 2, minute: 0 } }
    expect(todayHours({ periods: [fri] }, now)).toBe('Open today until 2:00')
    // a close at exactly midnight ends before today starts
    const thu = { open: { day: 5, hour: 22, minute: 0 }, close: { day: 6, hour: 0, minute: 0 } }
    expect(todayHours({ periods: [thu] }, now)).toBe('Closed today')
  })
  it('says not found for null, junk or an empty list', () => {
    expect(todayHours(null, now)).toBe('Hours not found')
    expect(todayHours('x', now)).toBe('Hours not found')
    expect(todayHours({}, now)).toBe('Hours not found')
    expect(todayHours({ periods: [] }, now)).toBe('Hours not found')
    expect(todayHours({ periods: [{ open: 'x' }] }, now)).toBe('Hours not found')
    expect(todayHours({ periods: [{ open: { day: 6, hour: 'a', minute: 0 }, close: { day: 6, hour: 9, minute: 0 } }] }, now)).toBe('Hours not found')
  })
})

describe('weekHours', () => {
  it('returns the weekday lines', () => {
    expect(weekHours({ weekdayDescriptions: ['Monday: 9 AM–5 PM', 'Tuesday: Closed'] })).toEqual(['Monday: 9 AM–5 PM', 'Tuesday: Closed'])
  })
  it('is null for anything else', () => {
    expect(weekHours(null)).toBeNull()
    expect(weekHours({})).toBeNull()
    expect(weekHours({ weekdayDescriptions: 'x' })).toBeNull()
    expect(weekHours({ weekdayDescriptions: ['a', 3] })).toBeNull()
    expect(weekHours({ weekdayDescriptions: [] })).toBeNull()
  })
})

describe('priceLine', () => {
  it('shows a range and minutes', () => {
    expect(priceLine({ priceMinAed: 150, priceMaxAed: 180, durationMin: 50 })).toBe('AED 150–180 per person · 50 min')
  })
  it('shows one price when min equals max', () => {
    expect(priceLine({ priceMinAed: 150, priceMaxAed: 150, durationMin: null })).toBe('AED 150 per person')
  })
  it('drops the minutes when there are none', () => {
    expect(priceLine({ priceMinAed: 150, priceMaxAed: 180, durationMin: null })).toBe('AED 150–180 per person')
  })
})

describe('distanceLine', () => {
  it('says how far from the centre', () => {
    expect(distanceLine({ short: 'JLT', km: 2.14 })).toBe('2.1 km from the JLT centre')
  })
  it('says position not found', () => expect(distanceLine(null)).toBe('Position not found'))
})

describe('approveLabel', () => {
  it('counts what is ticked', () => {
    expect(approveLabel(2, false)).toBe('Approve 2')
    expect(approveLabel(2, true)).toBe('Approve 2 with changes')
  })
  it('turns into Reject at none', () => {
    expect(approveLabel(0, false)).toBe('Reject')
    expect(approveLabel(0, true, true)).toBe('Reject')
  })
  it('has no count on a single-activity card', () => {
    expect(approveLabel(1, false, true)).toBe('Approve')
    expect(approveLabel(1, true, true)).toBe('Approve with changes')
  })
})

describe('doneMessage', () => {
  it('says what was decided', () => {
    expect(doneMessage('Core Reform Studio', 'approved', 2)).toBe('Core Reform Studio approved, 2 activities')
    expect(doneMessage('Core Reform Studio', 'approved', 1)).toBe('Core Reform Studio approved, 1 activity')
    expect(doneMessage('Core Reform Studio', 'edited_approved', 2)).toBe('Core Reform Studio approved with changes')
    expect(doneMessage('Core Reform Studio', 'rejected', 0, "Doesn't feel right")).toBe("Core Reform Studio rejected: Doesn't feel right")
    expect(doneMessage('Core Reform Studio', 'rejected', 0)).toBe('Core Reform Studio rejected')
    expect(doneMessage('A video', 'released', 0)).toBe('A video released')
    expect(doneMessage('A video', 'removed', 0)).toBe('A video removed')
  })
  it('leaves the count off an approval with none', () => {
    expect(doneMessage('Yoga loft', 'approved', 0)).toBe('Yoga loft approved')
  })
})

describe('runLines', () => {
  it('maps the five counts', () => {
    expect(runLines({ found: 11, changed: 9, closed: 0, held: 2, failed: 1 })).toEqual([
      { label: 'New finds', value: 11 },
      { label: 'Your places updated', value: 9 },
      { label: 'Marked closed', value: 0 },
      { label: 'Content held', value: 2 },
      { label: "Couldn't read", value: 1 },
    ])
  })
  it('says not recorded for anything malformed', () => {
    const none = ['New finds', 'Your places updated', 'Marked closed', 'Content held', "Couldn't read"].map((label) => ({ label, value: 'not recorded' }))
    expect(runLines(null)).toEqual(none)
    expect(runLines('x')).toEqual(none)
    expect(runLines({ found: 'x' })).toEqual(none)
    expect(runLines({ found: 4 })[0]).toEqual({ label: 'New finds', value: 4 })
    expect(runLines({ found: 4 })[1]).toEqual({ label: 'Your places updated', value: 'not recorded' })
    expect(runLines({ found: NaN })[0].value).toBe('not recorded')
    expect(runLines({ found: 1.5 })[0].value).toBe('not recorded')
    expect(runLines({ found: -1 })[0].value).toBe('not recorded')
  })
})

describe('runHeading', () => {
  const base = { startedAt: SAT_DUBAI_MORNING, finishedAt: null, undoneAt: null }
  it('says what state the run is in', () => {
    expect(runHeading({ ...base, status: 'running' })).toBe('Still running')
    expect(runHeading({ ...base, status: 'failed' })).toBe('This run stopped before it finished')
    expect(runHeading({ ...base, status: 'undone', undoneAt: '2026-11-30T08:00:00Z' })).toBe('You undid this run on 30 Nov')
    expect(runHeading({ ...base, status: 'done', finishedAt: '2026-11-28T02:42:00Z' })).toBe('Finished 06:42')
  })
  it('words a failed run by whether it recorded an error', () => {
    expect(runHeading({ ...base, status: 'failed', finishedAt: '2026-11-28T02:42:00Z', stoppedByError: true })).toBe('This run stopped before it finished')
    expect(runHeading({ ...base, status: 'failed', finishedAt: '2026-11-28T02:42:00Z', stoppedByError: false })).toBe("This run couldn't read any source")
  })
  it('puts an undone failed run first as undone', () => {
    expect(runHeading({ ...base, status: 'failed', undoneAt: '2026-11-30T08:00:00Z' })).toBe('You undid this run on 30 Nov')
  })
  it('copes with a missing time', () => {
    expect(runHeading({ ...base, status: 'done' })).toBe('Finished')
    expect(runHeading({ ...base, status: 'undone' })).toBe('You undid this run')
  })
})

describe('canUndoRun', () => {
  it('offers undo for a done or failed run not yet undone', () => {
    expect(canUndoRun({ status: 'done', undoneAt: null })).toBe(true)
    expect(canUndoRun({ status: 'failed', undoneAt: null })).toBe(true)
  })
  it('never for a running or undone run', () => {
    expect(canUndoRun({ status: 'running', undoneAt: null })).toBe(false)
    expect(canUndoRun({ status: 'undone', undoneAt: '2026-11-30T08:00:00Z' })).toBe(false)
    expect(canUndoRun({ status: 'failed', undoneAt: '2026-11-30T08:00:00Z' })).toBe(false)
  })
})

describe('undoRunConfirm', () => {
  it('says what will happen', () => {
    expect(undoRunConfirm({ startedAt: SAT_DUBAI_MORNING, waitingNow: 11, changesNow: 9 })).toBe(
      "Undo Saturday's run? 11 waiting finds will be rejected and 9 updates put back.")
  })
  it('has singular forms', () => {
    expect(undoRunConfirm({ startedAt: SAT_DUBAI_MORNING, waitingNow: 1, changesNow: 1 })).toBe(
      "Undo Saturday's run? 1 waiting find will be rejected and 1 update put back.")
  })
})

describe('paused lines', () => {
  it('names the date', () => {
    expect(pausedLine('2026-12-01')).toBe('Photos and reviews are paused until 1 Dec, to keep Google free.')
    expect(photosPausedLine('2026-12-01')).toBe('Photos are paused until 1 Dec, to keep Google free.')
  })
})

describe('undoRunResult', () => {
  it('says what was undone', () => {
    expect(undoRunResult({ rejected: 11, restored: 9, skipped: [] })).toBe('Run undone. 11 finds rejected, 9 updates put back.')
    expect(undoRunResult({ rejected: 1, restored: 1, skipped: [] })).toBe('Run undone. 1 find rejected, 1 update put back.')
  })
  it('says so when the run was already undone', () => {
    expect(undoRunResult({ result: 'alreadyUndone', rejected: 0, restored: 0, skipped: [] })).toBe('This run was already undone.')
  })
  it('adds what was left', () => {
    const s = [{ changeId: 1, field: 'a' }, { changeId: 2, field: 'b' }]
    expect(undoRunResult({ rejected: 11, restored: 9, skipped: s })).toBe(
      "Run undone. 11 finds rejected, 9 updates put back. 2 updates were left because they've changed since.")
    expect(undoRunResult({ rejected: 0, restored: 0, skipped: [s[0]] })).toBe(
      "Run undone. 0 finds rejected, 0 updates put back. 1 update was left because it's changed since.")
  })
})

describe('list and card lines (Task 6)', () => {
  it('a place row: area, activities, distance', () => {
    expect(placeRowLine({ short: 'JLT', areaText: 'Cluster T', activities: ['Reformer', 'Mat Pilates'], km: 2.14 })).toBe('JLT · Reformer, Mat Pilates · 2.1 km')
    expect(placeRowLine({ short: null, areaText: 'Cluster T', activities: [], km: null })).toBe('Cluster T')
    expect(placeRowLine({ short: null, areaText: null, activities: [], km: null })).toBe('')
  })
  it('an activity row: its place and price', () => {
    expect(activityRowLine({ placeName: 'Core', priceMinAed: 80, priceMaxAed: 95, durationMin: 45 })).toBe('Core · AED 80–95 per person · 45 min')
  })
  it('an event row: when, until, where', () => {
    expect(eventRowLine({ timeNote: 'Fridays 7pm', endsOn: '2026-12-20', placeName: 'Core' })).toBe('Fridays 7pm · until 20 Dec · Core')
    expect(eventRowLine({ timeNote: null, endsOn: null, placeName: null })).toBe('')
  })
  it('until reads the date as written', () => expect(untilLine('2026-12-01')).toBe('until 1 Dec'))
  it('a content row: kind and why it was held', () => {
    expect(contentRowLine({ kind: 'Video', heldBecause: 'Mentions a diet' })).toBe('Video · Mentions a diet')
    expect(contentRowLine({ kind: 'Podcast', heldBecause: null })).toBe('Podcast')
  })
  it('the position within a group', () => {
    expect(positionLine(0, 6, 'places')).toBe('1 of 6 places')
    expect(positionLine(0, 1, 'places')).toBe('1 of 1 place')
    expect(positionLine(1, 3, 'activities')).toBe('2 of 3 activities')
    expect(positionLine(0, 1, 'events')).toBe('1 of 1 event')
    expect(positionLine(0, 2, 'content')).toBe('1 of 2 held')
  })
  it("the run's day, in Dubai", () => {
    expect(runDay(SAT_DUBAI_MORNING)).toBe('Saturday 28 Nov')
    expect(runDay(SUN_DUBAI_EARLY)).toBe('Sunday 29 Nov')
  })
  it('the first of next month, in UTC', () => {
    expect(nextMonthStart(new Date('2026-11-28T10:00:00Z'))).toBe('2026-12-01')
    expect(nextMonthStart(new Date('2026-12-31T23:00:00Z'))).toBe('2027-01-01')
  })
  it('a group heading', () => expect(groupHeading('New places', 6)).toBe('New places · 6'))
})

describe('empty Google lines', () => {
  it('say plainly that Google has none yet', () => {
    expect(NO_PHOTOS_LINE).toBe('No photos on Google yet')
    expect(NO_REVIEWS_LINE).toBe('No reviews on Google yet')
  })
})

describe('failedSourcesLine', () => {
  it('names the sources that failed, in the order of the list', () => {
    expect(failedSourcesLine({ fresha: 'failed', mindbody: 'failed', bodify: 'ok' })).toBe("Couldn't read: Fresha, Mindbody")
    expect(failedSourcesLine({ mindbody: 'failed', fresha: 'failed' })).toBe("Couldn't read: Fresha, Mindbody")
  })
  it('is null when nothing failed or the value is not usable', () => {
    expect(failedSourcesLine(null)).toBeNull()
    expect(failedSourcesLine(undefined)).toBeNull()
    expect(failedSourcesLine([])).toBeNull()
    expect(failedSourcesLine('failed')).toBeNull()
    expect(failedSourcesLine({})).toBeNull()
    expect(failedSourcesLine({ fresha: 'ok', zomato: 'ok' })).toBeNull()
  })
  it('does not count skipped as a failure', () => {
    expect(failedSourcesLine({ fresha: 'skipped', zomato: 'failed' })).toBe("Couldn't read: Zomato")
    expect(failedSourcesLine({ fresha: 'skipped' })).toBeNull()
  })
  it('shows an unknown key as given', () => {
    expect(failedSourcesLine({ mystery: 'failed' })).toBe("Couldn't read: mystery")
  })
  it('uses plain site names', () => {
    expect(failedSourcesLine({ timeout: 'failed', podcastindex: 'failed', happening: 'failed' })).toBe(
      "Couldn't read: Time Out Dubai, Happening.ae, Podcast Index",
    )
  })
  it('has lowercase space-free keys with a name each', () => {
    expect(Object.keys(SOURCE_NAMES)).toHaveLength(24)
    for (const [k, v] of Object.entries(SOURCE_NAMES)) {
      expect(k).toMatch(/^[a-z]+$/)
      expect(v.length).toBeGreaterThan(0)
    }
  })
})

describe('trustedLine', () => {
  it('says how many went in without review, only when more than 0', () => {
    expect(trustedLine({ trusted: 3 })).toBe('3 went in without review')
    expect(trustedLine({ trusted: 1 })).toBe('1 went in without review')
    expect(trustedLine({ trusted: 0 })).toBeNull()
    expect(trustedLine({})).toBeNull()
    expect(trustedLine({ trusted: 'x' })).toBeNull()
    expect(trustedLine(null)).toBeNull()
  })
  it('names the queue sources', () => {
    expect(SOURCE_NAMES.overture).toBe('Overture')
    expect(SOURCE_NAMES.ren).toBe("Ren's links")
    expect(SOURCE_NAMES.member).toBe('Member suggestions')
  })
})
