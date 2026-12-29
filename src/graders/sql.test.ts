import { describe, expect, it } from 'vitest';
import { compareResults, cellsEqual } from './sql';

const exp = { columns: ['channel', 'Users'], rows: [['email', 10], ['search', 20.000001], ['social', null]] };

describe('cellsEqual', () => {
  it('uses relative tolerance for floats', () => {
    expect(cellsEqual(1_000_000, 1_000_000.5)).toBe(true);
    expect(cellsEqual(1.0, 1.00001)).toBe(false);
    expect(cellsEqual(0, 1e-7)).toBe(true);
  });
  it('treats NULL only equal to NULL', () => {
    expect(cellsEqual(null, null)).toBe(true);
    expect(cellsEqual(null, 0)).toBe(false);
  });
  it('accepts numeric strings against numbers', () => {
    expect(cellsEqual('3', 3)).toBe(true);
    expect(cellsEqual('', 0)).toBe(false);
  });
});

describe('compareResults', () => {
  it('passes regardless of row order and column case when unordered', () => {
    const got = { columns: ['CHANNEL', 'users'], rows: [['social', null], ['search', 20], ['email', 10]] };
    const d = compareResults(exp, got, false);
    expect(d.pass).toBe(true);
    expect(d.score).toBe(1);
  });
  it('fails on wrong order when ORDER BY is required, with a helpful summary', () => {
    const got = { columns: ['channel', 'users'], rows: [['social', null], ['search', 20], ['email', 10]] };
    const d = compareResults(exp, got, true);
    expect(d.pass).toBe(false);
    expect(d.summary).toMatch(/wrong order/);
    expect(d.firstOrderMismatch?.index).toBe(0);
  });
  it('reports missing and extra rows', () => {
    const got = { columns: ['channel', 'users'], rows: [['email', 10], ['search', 21]] };
    const d = compareResults(exp, got, false);
    expect(d.pass).toBe(false);
    expect(d.missingRows).toHaveLength(2);
    expect(d.extraRows).toEqual([['search', 21]]);
    expect(d.score).toBeCloseTo(1 / 3);
  });
  it('reports wrong columns', () => {
    const got = { columns: ['channel', 'n'], rows: [] };
    const d = compareResults(exp, got, false);
    expect(d.pass).toBe(false);
    expect(d.columnIssue?.message).toMatch(/Missing: users/);
    expect(d.score).toBe(0);
  });
  it('flags columns in the wrong order', () => {
    const got = { columns: ['users', 'channel'], rows: [] };
    expect(compareResults(exp, got, false).columnIssue?.message).toMatch(/different order/);
  });
  it('handles duplicate rows as a multiset', () => {
    const e = { columns: ['x'], rows: [[1], [1], [2]] };
    expect(compareResults(e, { columns: ['x'], rows: [[1], [2], [2]] }, false).pass).toBe(false);
    expect(compareResults(e, { columns: ['x'], rows: [[2], [1], [1]] }, false).pass).toBe(true);
  });
  it('matches floats near a rounding boundary', () => {
    const e = { columns: ['x'], rows: [[0.12345650000001]] };
    expect(compareResults(e, { columns: ['x'], rows: [[0.1234564999999]] }, false).pass).toBe(true);
  });
  it('passes empty expected and empty got', () => {
    expect(compareResults({ columns: ['a'], rows: [] }, { columns: ['A'], rows: [] }, true).pass).toBe(true);
  });
});
