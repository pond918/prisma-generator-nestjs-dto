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

  it('keeps the import of an arrow function validator', () => {
    expect(
      makeImportsFromPrismaClient(
        [
          field({
            ...withValidators,
            type: 'String',
            documentation:
              '/// @CustomValidator(Type, () => BoundToken, class-transformer)',
          }),
        ],
        '@prisma/client',
      ),
    ).toStrictEqual([{ from: 'class-transformer', destruct: ['Type'] }]);
  });

  it('decides the two kinds of import independently', () => {
    const cast = '/// @DtoCastType(BoundToken, ../bound-token)';
    const validator =
      '/// @CustomValidator(Type, () => BoundToken, class-transformer)';
    expect(
      makeImportsFromPrismaClient(
        [field({ type: 'String', documentation: validator })],
        '@prisma/client',
      ),
    ).toStrictEqual([]);
    expect(
      makeImportsFromPrismaClient(
        [field({ documentation: cast })],
        '@prisma/client',
      ),
    ).toStrictEqual([{ from: '../bound-token', destruct: ['BoundToken'] }]);
    expect(
      makeImportsFromPrismaClient(
        [field({ ...withValidators, documentation: `${cast}\n${validator}` })],
        '@prisma/client',
      ),
    ).toStrictEqual([
      { from: 'class-transformer', destruct: ['Type'] },
      { from: '../bound-token', destruct: ['BoundToken'] },
    ]);
  });

  describe('for a @DtoCastType annotation', () => {
    const castImports = (documentation: string) =>
      makeImportsFromPrismaClient([field({ documentation })], '@prisma/client');

    it('imports nothing without a module', () => {
      expect(castImports('/// @DtoCastType(MyType)')).toStrictEqual([]);
    });

    it('imports a named export', () => {
      expect(
        castImports('/// @DtoCastType(MyType, some-package)'),
      ).toStrictEqual([{ from: 'some-package', destruct: ['MyType'] }]);
    });

    it('imports the default export', () => {
      expect(
        castImports('/// @DtoCastType(MyType, ../types, default)'),
      ).toStrictEqual([{ from: '../types', default: 'MyType' }]);
    });

    it('imports a named export under an alias', () => {
      expect(
        castImports('/// @DtoCastType(MyTypeInterface, ../types, MyType)'),
      ).toStrictEqual([
        { from: '../types', destruct: [{ MyType: 'MyTypeInterface' }] },
      ]);
    });

    it('drops the type arguments of generic types', () => {
      expect(
        castImports(
          '/// @DtoCastType(MyGenericType<any>, other-package, GenericType)',
        ),
      ).toStrictEqual([
        { from: 'other-package', destruct: [{ GenericType: 'MyGenericType' }] },
      ]);
    });

    it('imports a generic type under the same name as a plain named export', () => {
      expect(
        castImports('/// @DtoCastType(Box<string>, ../box, Box<string>)'),
      ).toStrictEqual([{ from: '../box', destruct: ['Box'] }]);
    });

    it('throws when an import is requested without a module', () => {
      expect(() => castImports('/// @DtoCastType(MyType,)')).toThrow(
        "Invalid DTOCastType annotation. Requesting import but did not provide 'from' value.",
      );
    });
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
