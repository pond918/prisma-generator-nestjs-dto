import { makeImportsFromPrismaClient, mapDMMFToParsedField } from './helpers';
import type { DMMF } from '@prisma/generator-helper';
import { ParsedField } from './types';

describe('makeImportsFromPrismaClient', () => {
  const field = (overrides: Partial<ParsedField> = {}): ParsedField => ({
    kind: 'scalar',
    name: 'unitPrice',
    type: 'Decimal',
    isRequired: true,
    isList: false,
    documentation:
      '/// @DtoCastType(string)\n/// @CustomValidator(IsMoneyString, ../validators)',
    ...overrides,
  });
  const withValidators = {
    classValidators: [{ name: 'IsDecimal' }],
  };

  it('imports the @CustomValidator validator of a field with class validators', () => {
    expect(
      makeImportsFromPrismaClient([field(withValidators)], '@prisma/client'),
    ).toStrictEqual([{ from: '../validators', destruct: ['IsMoneyString'] }]);
  });

  it('does not import it for a field without class validators', () => {
    expect(
      makeImportsFromPrismaClient([field()], '@prisma/client'),
    ).toStrictEqual([]);
  });

  it('does not import it for an API response field', () => {
    expect(
      makeImportsFromPrismaClient(
        [field({ ...withValidators, createApiResp: true })],
        '@prisma/client',
        'create',
      ),
    ).toStrictEqual([]);
  });

  it('still imports the type of a @DtoCastType annotation without class validators', () => {
    expect(
      makeImportsFromPrismaClient(
        [
          field({
            documentation: '/// @DtoCastType(BoundToken, ../bound-token)',
          }),
        ],
        '@prisma/client',
      ),
    ).toStrictEqual([{ from: '../bound-token', destruct: ['BoundToken'] }]);
  });
});

describe('map DMMF.Field to ParsedField', () => {
  const field: DMMF.Field = {
    name: 'a',
    kind: 'scalar',
    type: 'string',
    isRequired: false,
    isUnique: false,
    isUpdatedAt: false,
    isList: false,
    isId: false,
    isReadOnly: false,
    isGenerated: false,
    hasDefaultValue: false,
  };

  const overrides = { name: 'b' };

  it('overrides "name" property', () => {
    const parsedField = mapDMMFToParsedField(field, overrides);
    expect(parsedField.name).toBe(overrides.name);
  });

  test('preserves all other properties from "field"', () => {
    const parsedField = mapDMMFToParsedField(field, overrides);
    Object.keys(field)
      .filter((key) => key !== 'name')
      .forEach((key) => {
        expect(parsedField[key as keyof ParsedField]).toBe(field[key]);
      });
  });
});
