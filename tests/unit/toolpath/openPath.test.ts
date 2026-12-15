import { describe, expect, it } from 'vitest'
import { openPathSegment } from '../../../src/core/toolpath/moves'

const ctx = { safeZ: 5, approachZ: 0.5, feedXY: 300, feedZ: 60 }
const groove = [
  { x: 0, y: 0 },
  { x: 2, y: 0 },
  { x: 4, y: 0 }
]

describe('open grooves cut in several depths (D-050, issue #4)', () => {
  const moves = openPathSegment(groove, [-0.05, -0.1], ctx).moves

  it('cuts each depth once, always in the same direction', () => {
    const cuts = moves.filter((m) => m.kind === 'feed')
    expect(cuts.map((m) => [m.x, m.z])).toEqual([
      [2, -0.05],
      [4, -0.05],
      [2, -0.1],
      [4, -0.1]
    ])
  })

  it('lifts out and goes back above the board between depths', () => {
    const i = moves.findIndex((m) => m.kind === 'retract')
    expect(moves[i]).toMatchObject({ x: 4, z: 5 })
    expect(moves[i + 1]).toMatchObject({ kind: 'rapid', x: 0, z: 5 })
    expect(moves[i + 2]).toMatchObject({ kind: 'rapid', x: 0, z: 0.5 })
    expect(moves[i + 3]).toMatchObject({ kind: 'plunge', x: 0, z: -0.1 })
    // no sideways rapid below safe Z (D-014)
    let prev = moves[0]
    for (const m of moves.slice(1)) {
      if (m.kind === 'rapid' && (m.x !== prev.x || m.y !== prev.y)) expect(m.z).toBeGreaterThanOrEqual(5)
      prev = m
    }
  })

  it('one depth: one trip', () => {
    const one = openPathSegment(groove, [-0.05], ctx).moves
    expect(one.filter((m) => m.kind === 'feed')).toHaveLength(2)
    expect(one.filter((m) => m.kind === 'retract')).toHaveLength(1)
  })
})
