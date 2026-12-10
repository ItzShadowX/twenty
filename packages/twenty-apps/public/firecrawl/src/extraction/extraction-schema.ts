import { isNonEmptyString, isNumber, isString } from '@sniptt/guards';

type ExtractionItemProperty = {
  type: 'string' | 'number';
  description: string;
};

export type ExtractionField =
  | { type: 'string'; description: string; enum?: readonly string[] }
  | { type: 'number'; description: string; allowZero?: boolean }
  | { type: 'boolean'; description: string }
  | {
      type: 'objectList';
      description: string;
      itemProperties: Record<string, ExtractionItemProperty>;
    };

export type ExtractionSchema = {
  prompt: string;
  fields: Record<string, ExtractionField>;
};

export type ExtractedValue =
  | string
  | number
  | boolean
  | Record<string, string | number>[];

export type ExtractedRecord = Record<string, ExtractedValue | undefined>;

// Firecrawl JSON mode accepts nested JSON Schema.
export const toFirecrawlJsonSchema = (
  schema: ExtractionSchema,
): Record<string, unknown> => {
  const properties: Record<string, unknown> = {};

  for (const [name, field] of Object.entries(schema.fields)) {
    if (field.type === 'objectList') {
      properties[name] = {
        type: 'array',
        description: field.description,
        items: {
          type: 'object',
          properties: Object.fromEntries(
            Object.entries(field.itemProperties).map(([itemName, item]) => [
              itemName,
              { type: item.type, description: item.description },
            ]),
          ),
        },
      };
      continue;
    }

    properties[name] = {
      type: field.type,
      description: field.description,
      ...(field.type === 'string' && field.enum ? { enum: field.enum } : {}),
    };
  }

  return { type: 'object', properties };
};

type TwentyResponseSchema = {
  type: 'object';
  properties: Record<
    string,
    { type: 'string' | 'number' | 'boolean'; description?: string }
  >;
  required?: string[];
  additionalProperties?: false;
};

// The workspace AI only returns flat primitives, so lists travel as JSON strings.
export const toTwentyResponseSchema = (
  schema: ExtractionSchema,
): TwentyResponseSchema => {
  const properties: TwentyResponseSchema['properties'] = {};

  for (const [name, field] of Object.entries(schema.fields)) {
    if (field.type === 'objectList') {
      properties[name] = {
        type: 'string',
        description: `${field.description} Return a JSON array of objects with the keys ${Object.entries(
          field.itemProperties,
        )
          .map(([itemName, item]) => `"${itemName}" (${item.description})`)
          .join(', ')}. Return "[]" when there are none.`,
      };
      continue;
    }

    properties[name] = {
      type: field.type,
      description:
        field.type === 'string' && field.enum
          ? `${field.description} One of: ${field.enum.join(', ')}.`
          : field.description,
    };
  }

  return {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
};

const parseObjectList = (
  raw: unknown,
  itemProperties: Record<string, ExtractionItemProperty>,
): Record<string, string | number>[] => {
  let list: unknown = raw;

  if (isString(raw)) {
    const start = raw.indexOf('[');
    const end = raw.lastIndexOf(']');

    try {
      list =
        start >= 0 && end > start ? JSON.parse(raw.slice(start, end + 1)) : [];
    } catch {
      list = [];
    }
  }

  if (!Array.isArray(list)) {
    return [];
  }

  return list
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === 'object'),
    )
    .map((item) => {
      const normalized: Record<string, string | number> = {};

      for (const [itemName, property] of Object.entries(itemProperties)) {
        const value = item[itemName];

        if (
          property.type === 'number' &&
          isNumber(value) &&
          Number.isFinite(value)
        ) {
          normalized[itemName] = value;
        } else if (
          property.type === 'string' &&
          isString(value) &&
          value.trim()
        ) {
          normalized[itemName] = value.trim();
        }
      }

      return normalized;
    })
    .filter((item) => Object.keys(item).length > 0);
};

const UNKNOWN_STRING_VALUES = new Set([
  'unknown',
  'n/a',
  'na',
  'none',
  'null',
  'not available',
  'not specified',
  'not stated',
  '-',
]);

export const parseExtraction = (
  schema: ExtractionSchema,
  raw: unknown,
): ExtractedRecord | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const source = raw as Record<string, unknown>;
  const result: ExtractedRecord = {};

  for (const [name, field] of Object.entries(schema.fields)) {
    const value = source[name];

    switch (field.type) {
      case 'string': {
        if (!isString(value)) {
          break;
        }

        const trimmed = value.trim();

        if (!trimmed || UNKNOWN_STRING_VALUES.has(trimmed.toLowerCase())) {
          break;
        }

        if (field.enum) {
          const match = field.enum.find(
            (option) => option.toLowerCase() === trimmed.toLowerCase(),
          );

          if (match) {
            result[name] = match;
          }
          break;
        }

        result[name] = trimmed;
        break;
      }
      case 'number': {
        const parsed = isNumber(value)
          ? value
          : isNonEmptyString(value)
            ? Number(value.replace(/[^0-9.]/g, ''))
            : Number.NaN;

        if (
          Number.isFinite(parsed) &&
          (parsed > 0 || (parsed === 0 && field.allowZero === true))
        ) {
          result[name] = parsed;
        }
        break;
      }
      case 'boolean': {
        if (typeof value === 'boolean') {
          result[name] = value;
        }
        break;
      }
      case 'objectList': {
        result[name] = parseObjectList(value, field.itemProperties);
        break;
      }
    }
  }

  return result;
};

export const getExtractedString = (
  record: ExtractedRecord | null | undefined,
  name: string,
): string | undefined => {
  const value = record?.[name];

  return isString(value) ? value : undefined;
};

export const getExtractedNumber = (
  record: ExtractedRecord | null | undefined,
  name: string,
): number | undefined => {
  const value = record?.[name];

  return isNumber(value) ? value : undefined;
};

export const getExtractedList = (
  record: ExtractedRecord | null | undefined,
  name: string,
): Record<string, string | number>[] => {
  const value = record?.[name];

  return Array.isArray(value) ? value : [];
};

// Earlier records win; a field is taken from the first record that has it.
export const mergeExtractions = (
  records: (ExtractedRecord | null | undefined)[],
): ExtractedRecord => {
  const merged: ExtractedRecord = {};

  for (const record of records) {
    if (!record) {
      continue;
    }

    for (const [name, value] of Object.entries(record)) {
      if (value === undefined || name in merged) {
        continue;
      }

      if (Array.isArray(value) && value.length === 0) {
        continue;
      }

      merged[name] = value;
    }
  }

  return merged;
};
