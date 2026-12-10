import { describe, expect, it } from 'vitest';

import {
  parseExtraction,
  toFirecrawlJsonSchema,
  toTwentyResponseSchema,
  type ExtractionSchema,
} from 'src/extraction/extraction-schema';

const SCHEMA: ExtractionSchema = {
  prompt: 'Extract.',
  fields: {
    industry: { type: 'string', description: 'Industry' },
    businessModel: {
      type: 'string',
      description: 'Model',
      enum: ['B2B', 'B2C'],
    },
    employeeCount: { type: 'number', description: 'Employees' },
    openRoleCount: {
      type: 'number',
      description: 'Open roles',
      allowZero: true,
    },
    people: {
      type: 'objectList',
      description: 'People',
      itemProperties: {
        name: { type: 'string', description: 'Name' },
        title: { type: 'string', description: 'Title' },
      },
    },
  },
};

describe('parseExtraction', () => {
  it('keeps valid values and drops placeholders', () => {
    expect(
      parseExtraction(SCHEMA, {
        industry: 'Not available',
        businessModel: 'b2b',
        employeeCount: '1,200 employees',
        openRoleCount: 0,
        people: [{ name: 'Ada Lovelace', title: 'CTO' }, { title: '  ' }],
      }),
    ).toEqual({
      businessModel: 'B2B',
      employeeCount: 1200,
      openRoleCount: 0,
      people: [{ name: 'Ada Lovelace', title: 'CTO' }],
    });
  });

  it('rejects enum values outside the list and zero counts unless allowed', () => {
    expect(
      parseExtraction(SCHEMA, {
        businessModel: 'Enterprise',
        employeeCount: 0,
      }),
    ).toEqual({
      people: [],
    });
  });

  it('parses object lists returned as JSON strings by the flat Twenty schema', () => {
    const parsed = parseExtraction(SCHEMA, {
      people: JSON.stringify([{ name: 'Grace Hopper', title: 'CEO' }]),
    });

    expect(parsed?.people).toEqual([{ name: 'Grace Hopper', title: 'CEO' }]);
  });

  it('returns null for non-object input', () => {
    expect(parseExtraction(SCHEMA, null)).toBeNull();
    expect(parseExtraction(SCHEMA, ['a'])).toBeNull();
  });
});

describe('schema conversion', () => {
  it('keeps object lists nested for Firecrawl and flattens them for Twenty AI', () => {
    const firecrawl = toFirecrawlJsonSchema(SCHEMA) as {
      properties: Record<string, { type: string }>;
    };
    const twenty = toTwentyResponseSchema(SCHEMA) as {
      properties: Record<string, { type: string }>;
    };

    expect(firecrawl.properties.people.type).toBe('array');
    expect(twenty.properties.people.type).toBe('string');
    expect(
      Object.values(twenty.properties).every((property) =>
        ['string', 'number', 'boolean'].includes(property.type),
      ),
    ).toBe(true);
  });
});
