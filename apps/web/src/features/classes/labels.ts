import { roadAndGround, type ClassProgress, type ClassType } from '@pulikkal/shared';

/** D-147: the words of the two kinds of class (docs/09 §2 "Road and ground classes"). */
export const CLASS_TYPE_LABELS: Record<ClassType, string> = { road: 'Road', ground: 'Ground' };

/** The Road / Ground choice that starts the −1, Correction and Add extra classes dialogs. */
export function classTypeOptions(groundOffered: boolean) {
  return [
    { value: 'road', label: 'Road' },
    { value: 'ground', label: 'Ground', disabled: !groundOffered },
  ];
}

/** "Road class 13 of 25 saved for Rahul." */
export function classSavedText(kind: ClassType, progress: ClassProgress, name: string): string {
  const part = roadAndGround(progress)[kind];
  return `${CLASS_TYPE_LABELS[kind]} class ${part.done} of ${part.total} saved for ${name}.`;
}

/** "Reduced to 12 of 25 road classes." */
export function reducedText(kind: ClassType, progress: ClassProgress): string {
  const part = roadAndGround(progress)[kind];
  return `Reduced to ${part.done} of ${part.total} ${kind} classes.`;
}

/** The confirm of `SAME_DAY_CLASS`: "A road class is already marked on this date for Rahul. Add another?" */
export function sameDayClassText(kind: ClassType, name: string): string {
  return `A ${kind} class is already marked on this date for ${name}. Add another?`;
}

/** `CLASS_COUNT_OUT_OF_RANGE` on a +1. */
export const PLUS_ONE_FULL_TEXT: Record<ClassType, string> = {
  road: 'All road classes are done for this student.',
  ground: 'All ground classes are done for this student.',
};
