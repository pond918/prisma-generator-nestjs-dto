import type { DMMF } from '@prisma/generator-helper';
import path from 'node:path';
import { run } from './index';
import { WriteableFileSpecs } from './types';

// Only used to compute the relative import paths, nothing is written to disk.
const output = path.join('tmp', 'nestjs-dto');

const scalar = (
  name: string,
  type: string,
  documentation = '',
  overrides: Partial<DMMF.Field> = {},
): DMMF.Field => ({
  kind: 'scalar',
  name,
  type,
  documentation,
  isRequired: true,
  isList: false,
  isUnique: false,
  isId: false,
  isReadOnly: false,
  hasDefaultValue: false,
  ...overrides,
});

const relation = (
  name: string,
  type: string,
  relationName: string,
  overrides: Partial<DMMF.Field> = {},
): DMMF.Field => ({
  kind: 'object',
  name,
  type,
  relationName,
  relationFromFields: [],
  relationToFields: [],
  isRequired: true,
  isList: false,
  isUnique: false,
  isId: false,
  isReadOnly: false,
  hasDefaultValue: false,
  ...overrides,
});

const usage: DMMF.Model = {
  name: 'Usage',
  dbName: null,
  primaryKey: null,
  uniqueFields: [],
  uniqueIndexes: [{ name: 'note_token', fields: ['note', 'token'] }],
  fields: [
    scalar('id', 'Int', '', { isId: true }),
    scalar(
      'unitPrice',
      'Decimal',
      '/// @DtoCastType(string)\n/// @CustomValidator(IsMoneyString, ../validators)',
    ),
    scalar(
      'token',
      'String',
      '/// @DtoCastType(BoundToken, ../bound-token)\n/// @CustomValidator(Type, () => BoundToken, class-transformer)',
    ),
    scalar('payload', 'Json', '/// @DtoCastType(Box<string>, ../box, Box)'),
    scalar('blob', 'Bytes', '/// @DtoCastType(string)'),
    scalar('raw', 'Json', '/// @DtoCastType(any)', { isRequired: false }),
    scalar(
      'computed',
      'Int',
      '/// @DtoCreateApiResponse\n/// @DtoUpdateApiResponse\n/// @CustomValidator(IsFoo, ../validators)',
      { isRequired: false },
    ),
    scalar('note', 'String', '/// @CustomValidator(IsShort, ../validators)', {
      isRequired: false,
    }),
    scalar('categoryId', 'Int'),
    relation('category', 'Category', 'UsageCategory', {
      relationFromFields: ['categoryId'],
      relationToFields: ['id'],
      documentation:
        '/// @DtoRelationCanCreateOnCreate\n/// @DtoRelationCanConnectOnCreate\n/// @DtoRelationCanConnectOnUpdate\n/// @CustomValidator(HasCategory, ../validators)',
    }),
  ],
};

const category: DMMF.Model = {
  name: 'Category',
  dbName: null,
  primaryKey: null,
  uniqueFields: [],
  uniqueIndexes: [],
  fields: [
    scalar('id', 'Int', '', { isId: true }),
    relation('usages', 'Usage', 'UsageCategory', { isList: true }),
  ],
};

type Options = Partial<Parameters<typeof run>[0]>;

// The generator annotates the DMMF in place, so every run gets its own copy.
const generate = (overrides: Options = {}): WriteableFileSpecs[] => {
  const dmmf = {
    datamodel: {
      models: [usage, category],
      types: [],
      enums: [],
    },
  } as unknown as DMMF.Document;
  return run({
    output,
    dmmf: JSON.parse(JSON.stringify(dmmf)),
    exportRelationModifierClasses: false,
    outputToNestJsResourceStructure: true,
    flatResourceStructure: false,
    connectDtoPrefix: 'Connect',
    createDtoPrefix: 'Create',
    updateDtoPrefix: 'Update',
    dtoSuffix: 'Dto',
    entityPrefix: '',
    entitySuffix: '',
    fileNamingStyle: 'kebab',
    classValidation: true,
    outputType: 'class',
    noDependencies: false,
    definiteAssignmentAssertion: false,
    prismaClientImportPath: '@prisma/client',
    forceIdOnConnect: false,
    ...overrides,
  });
};

const source = (files: WriteableFileSpecs[], name: string): string => {
  const file = files.find(({ fileName }) => fileName.endsWith(name));
  if (!file) throw new Error(`"${name}" was not generated`);
  return file.content;
};
const entity = (files: WriteableFileSpecs[]) =>
  source(files, 'usages/entities/usage.entity.ts');
const plainDto = (files: WriteableFileSpecs[]) =>
  source(files, 'usages/dto/usage.dto.ts');
const createDto = (files: WriteableFileSpecs[]) =>
  source(files, 'usages/dto/create-usage.dto.ts');
const updateDto = (files: WriteableFileSpecs[]) =>
  source(files, 'usages/dto/update-usage.dto.ts');
const connectDto = (files: WriteableFileSpecs[]) =>
  source(files, 'usages/dto/connect-usage.dto.ts');

describe('run', () => {
  beforeEach(() => {
    // the generator logs every model it processes
    jest.spyOn(console, 'info').mockImplementation(() => undefined);
  });

  describe('with a @DtoCastType(string) field annotated with @CustomValidator', () => {
    it('emits the wrapper constructor on every face', () => {
      const faces = [entity, plainDto, createDto, updateDto].map((face) =>
        face(generate()),
      );
      faces.forEach((face) => {
        expect(face).toContain('type: String,');
        expect(face).not.toContain('type: string,');
        expect(face).toMatch(/unitPrice\??: string ;/);
      });
    });

    it('imports the validator only into the DTOs that generate it', () => {
      [entity, plainDto].forEach((face) => {
        const content = face(generate());
        expect(content).not.toContain(`from '../validators'`);
        expect(content).not.toContain('@IsMoneyString()');
      });
      [createDto, updateDto].forEach((face) => {
        const content = face(generate());
        expect(content).toContain(`import {IsMoneyString,`);
        expect(content).toContain('@IsMoneyString()\nunitPrice');
      });
    });

    it('imports no validator at all without classValidation', () => {
      const files = generate({ classValidation: false });
      [entity, plainDto, createDto, updateDto, connectDto].forEach((face) => {
        const content = face(files);
        expect(content).not.toContain(`from '../validators'`);
        expect(content).not.toContain('class-validator');
        expect(content).not.toContain('@IsMoneyString()');
      });
    });
  });

  describe('with other @DtoCastType forms', () => {
    it('keeps the import of a cast type on every face', () => {
      [entity, plainDto, createDto, updateDto, connectDto].forEach((face) => {
        expect(face(generate())).toContain(
          `import {BoundToken} from '../bound-token'`,
        );
      });
      expect(entity(generate())).toMatch(/token: BoundToken ;/);
    });

    it('does not import the validator of a cast type where none is generated', () => {
      // the entity has no `@Type(() => BoundToken)` to use it
      expect(entity(generate())).not.toContain(`'class-transformer', 'Type'`);
    });

    it('drops the type arguments in the decorator, not in the property', () => {
      const content = entity(generate());
      expect(content).toContain('type: Box,');
      expect(content).not.toContain('type: Box<string>,');
      expect(content).toMatch(/payload: Box<string> ;/);
      expect(content).toContain(`import {Box} from '../box'`);
    });

    it('falls back to the scalar type for a keyword without constructor', () => {
      const content = entity(generate());
      expect(content).not.toContain('type: any');
      expect(content).toMatch(/raw: any\s+\| null;/);
    });

    it('uses the wrapper constructor in the @Type decorator of a cast Bytes field', () => {
      const content = entity(generate());
      expect(content).toContain('@Type(() => String)');
      expect(content).not.toContain('@Type(() => string)');
      expect(content).toMatch(/blob: string ;/);
    });
  });

  describe('with @CustomValidator on fields whose validators are not generated', () => {
    it('does not import it for API response fields', () => {
      expect(createDto(generate())).not.toContain('IsFoo');
      expect(updateDto(generate())).not.toContain('IsFoo');
      expect(createDto(generate())).not.toContain('@IsFoo()');
    });

    it('imports it for relation inputs that generate it', () => {
      const content = createDto(generate());
      expect(content).toContain('@HasCategory()');
      expect(content).toMatch(
        /import \{IsMoneyString,IsShort,HasCategory\} from '\.\.\/validators'/,
      );
    });

    it('imports it for the fields of a compound unique input', () => {
      const content = connectDto(generate());
      expect(content).toContain('@IsShort()');
      expect(content).toContain(`import {IsShort} from '../validators'`);
      expect(content).toContain('@Type(() => BoundToken)');
      expect(content).toContain(`import {Type} from 'class-transformer'`);
    });

    it('imports none of them without classValidation', () => {
      const files = generate({ classValidation: false });
      const content = connectDto(files);
      expect(content).not.toContain('@IsShort()');
      expect(content).not.toContain(`from '../validators'`);
      expect(content).not.toContain('@Type(() => BoundToken)');
      // the cast type of the property is still needed
      expect(content).toContain(`import {BoundToken} from '../bound-token'`);
      expect(createDto(files)).not.toContain('@HasCategory()');
    });
  });
});
