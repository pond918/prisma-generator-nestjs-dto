import type { DMMF } from '@prisma/generator-helper';
import {
  castTypeToConstructor,
  decorateApiProperty,
  parseApiProperty,
} from './api-decorator';
import { ParsedField } from './types';

const dmmfField = (documentation: string): DMMF.Field => ({
  name: 'unitPrice',
  kind: 'scalar',
  type: 'Decimal',
  documentation,
  isRequired: true,
  isUnique: false,
  isUpdatedAt: false,
  isList: false,
  isId: false,
  isReadOnly: false,
  isGenerated: false,
  hasDefaultValue: false,
});

// mirrors the generator: the first argument of the annotation is the cast type
const castField = (
  castType: string,
  extra: Partial<ParsedField> = {},
): ParsedField => {
  const field = dmmfField(`/// @DtoCastType(${castType})`);
  return {
    ...field,
    apiProperties: parseApiProperty(field, { default: false }),
    ...extra,
  };
};

describe('castTypeToConstructor', () => {
  it.each([
    ['string', 'String'],
    ['number', 'Number'],
    ['boolean', 'Boolean'],
    ['object', 'Object'],
    ['bigint', 'BigInt'],
    ['symbol', 'Symbol'],
    ['BoundToken', 'BoundToken'],
    ['MyNamespace.MyType', 'MyNamespace.MyType'],
    ['OtherType<SomeType>', 'OtherType'],
  ])('maps the type %s to the constructor %s', (castType, constructor) => {
    expect(castTypeToConstructor(castType)).toBe(constructor);
  });

  it.each(['any', 'unknown', 'never', 'void'])(
    'has no constructor for the type %s',
    (castType) => {
      expect(castTypeToConstructor(castType)).toBeUndefined();
    },
  );
});

describe('decorateApiProperty', () => {
  it('keeps the scalar type of a field without a cast', () => {
    const field = castField('');
    expect(decorateApiProperty(field, undefined)).toBe(
      "@ApiProperty({\n  type: 'number',\n  format: 'double',\nrequired: true,\n})\n",
    );
  });

  describe('with a @DtoCastType annotation', () => {
    it('uses the wrapper constructor of a built-in type keyword', () => {
      expect(decorateApiProperty(castField('string'), 'string')).toBe(
        "@ApiProperty({\n  format: 'double',\ntype: String,\nrequired: true,\n})\n",
      );
    });

    it('keeps a class as is', () => {
      expect(
        decorateApiProperty(castField('BoundToken'), 'BoundToken'),
      ).toContain('type: BoundToken,\n');
    });

    it('drops the type arguments of a generic type', () => {
      expect(
        decorateApiProperty(
          castField('OtherType<SomeType>'),
          'OtherType<SomeType>',
        ),
      ).toContain('type: OtherType,\n');
    });

    it('falls back to the scalar type for a keyword without constructor', () => {
      expect(decorateApiProperty(castField('any'), 'any')).toBe(
        "@ApiProperty({\n  type: 'number',\n  format: 'double',\nrequired: true,\n})\n",
      );
    });

    it('uses the wrapper constructor in the @Type decorator too', () => {
      const field = castField('string');
      field.apiProperties?.push({
        name: 'type_decorator',
        value: 'Buffer',
        noEncapsulation: true,
      });
      expect(decorateApiProperty(field, 'string')).toBe(
        "@ApiProperty({\n  format: 'double',\ntype: String,\nrequired: true,\n})\n@Type(() => String)\n",
      );
    });

    it('uses the wrapper constructor in @ApiResponseProperty too', () => {
      const field = castField('string', { createApiResp: true });
      expect(decorateApiProperty(field, 'string', 'create')).toBe(
        "@ApiResponseProperty({\n  format: 'double',\ntype: String,\n})\n",
      );
    });
  });
});
