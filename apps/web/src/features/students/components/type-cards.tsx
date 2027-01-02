import {
  STUDENT_CATEGORIES,
  studentCategoryLabel,
  studentMarkVariant,
  type StudentCategory,
} from '@pulikkal/shared';
import { cn } from '../../../components/ui/cn';
import { LPlate } from '../../../components/ui/LPlate';

export interface TypeCardsProps {
  value: StudentCategory;
  onChange: (next: StudentCategory) => void;
  offered: (category: StudentCategory) => boolean;
  /** Show only these types (the instructor's "Add student" lists the types the owner switched on). */
  only?: StudentCategory[];
  /** The branch's class defaults (D-147); the subtitle is shorter when unknown. */
  roadClasses?: number;
  groundClasses?: number;
  hours?: number;
}

/**
 * The three types as radio cards, Learning + Licence first (D-090, docs/09 SCR-STUDENT-FORM). Native
 * radio inputs give the group and the arrow keys; a type no active class offers is disabled.
 */
export function TypeCards({
  value,
  onChange,
  offered,
  only,
  roadClasses,
  groundClasses,
  hours,
}: TypeCardsProps) {
  const subtitle = (category: StudentCategory): string => {
    if (category === 'licence_only') return 'Test and licence only, no classes';
    // "25 road + 5 ground classes × 4 hours"; the ground part is left out when it is 0.
    const classes =
      roadClasses !== undefined && groundClasses !== undefined && hours !== undefined
        ? `${roadClasses} road${groundClasses > 0 ? ` + ${groundClasses} ground` : ''} classes × ${hours} hours`
        : 'Classes';
    return category === 'learning_licence' ? `${classes}, and the licence` : classes;
  };
  return (
    <fieldset className="space-y-2">
      <legend className="text-[13px] font-semibold text-text">Type</legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {STUDENT_CATEGORIES.filter((c) => !only || only.includes(c)).map((category) => {
          const available = offered(category);
          const hintId = `student-type-${category}-hint`;
          return (
            <label
              key={category}
              className={cn(
                'flex min-h-[72px] cursor-pointer flex-col items-start gap-1 rounded-md border border-border bg-surface p-3 text-left transition-colors',
                'has-[:checked]:border-black has-[:checked]:bg-subtle has-[:checked]:ring-2 has-[:checked]:ring-black',
                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-black',
                !available && 'cursor-not-allowed opacity-60',
              )}
            >
              <input
                type="radio"
                name="student-type"
                className="sr-only"
                aria-label={studentCategoryLabel(category)}
                aria-describedby={hintId}
                checked={value === category}
                disabled={!available}
                onChange={() => onChange(category)}
              />
              <span className="flex items-center gap-2">
                <LPlate size={20} variant={studentMarkVariant(category)} />
                <span className="font-display text-[18px] font-bold uppercase leading-[1.1] text-text">
                  {studentCategoryLabel(category)}
                </span>
              </span>
              <span id={hintId} className="text-[12px] text-text-secondary">
                {available ? subtitle(category) : 'Set its fee in Settings'}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
