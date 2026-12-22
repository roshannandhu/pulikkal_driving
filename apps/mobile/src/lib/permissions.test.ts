import { describe, expect, it } from 'vitest';
import { permissionNotice, permissionPatch } from './permissions';

const arun = {
  collect_fees: true,
  add_extra_classes: false,
  add_students: ['learning_licence', 'licence_only'] as ('learning_licence' | 'learning' | 'licence_only')[],
};

describe('permissionPatch (EP-STF-04, D-093)', () => {
  it('changes one of the two plain switches', () => {
    expect(permissionPatch(arun, { kind: 'collect_fees', on: false })).toEqual({ collect_fees: false });
    expect(permissionPatch(arun, { kind: 'add_extra_classes', on: true })).toEqual({ add_extra_classes: true });
  });

  it('sends the whole list of types, in the usual order, with the changed one switched', () => {
    expect(permissionPatch(arun, { kind: 'type', category: 'learning', on: true })).toEqual({
      add_students: ['learning_licence', 'learning', 'licence_only'],
    });
    expect(permissionPatch(arun, { kind: 'type', category: 'licence_only', on: false })).toEqual({
      add_students: ['learning_licence'],
    });
    expect(permissionPatch({ ...arun, add_students: [] }, { kind: 'type', category: 'learning', on: true })).toEqual({
      add_students: ['learning'],
    });
  });
});

describe('permissionNotice', () => {
  it('names what changed for whom', () => {
    expect(permissionNotice({ kind: 'collect_fees', on: false }, 'Arun')).toBe('Taking fees is now off for Arun');
    expect(permissionNotice({ kind: 'add_extra_classes', on: true }, 'Arun')).toBe(
      'Adding extra classes is now on for Arun',
    );
    expect(permissionNotice({ kind: 'type', category: 'licence_only', on: true }, 'Arun')).toBe(
      'Adding Licence Only students is now on for Arun',
    );
  });
});
