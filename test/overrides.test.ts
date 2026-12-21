import { describe, expect, it } from 'vitest';
import { parseJsonObject, parseJsonObjectOrNull } from '../src/lib/overrides';

describe('parseJsonObject', () => {
  it('returns {} for null/undefined', () => {
    expect(parseJsonObject(null)).toEqual({});
    expect(parseJsonObject(undefined)).toEqual({});
  });

  it('returns {} for invalid JSON', () => {
    expect(parseJsonObject('not json')).toEqual({});
  });

  it('returns {} for JSON that is not a plain object', () => {
    expect(parseJsonObject('[1,2]')).toEqual({});
    expect(parseJsonObject('"a string"')).toEqual({});
    expect(parseJsonObject('42')).toEqual({});
  });

  it('parses a valid object', () => {
    expect(parseJsonObject('{"a":1,"b":{"c":2}}')).toEqual({ a: 1, b: { c: 2 } });
  });
});

describe('parseJsonObjectOrNull', () => {
  it('returns null for null/undefined', () => {
    expect(parseJsonObjectOrNull(null)).toBeNull();
    expect(parseJsonObjectOrNull(undefined)).toBeNull();
  });

  it('returns {} for an empty object string', () => {
    expect(parseJsonObjectOrNull('{}')).toEqual({});
  });

  it('parses a valid object', () => {
    expect(parseJsonObjectOrNull('{"a":1}')).toEqual({ a: 1 });
  });

  it('returns {} for invalid JSON (still distinct from null)', () => {
    expect(parseJsonObjectOrNull('not json')).toEqual({});
  });
});
