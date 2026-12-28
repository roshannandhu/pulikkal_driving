import {
  LICENCE_BAR,
  formatDate,
  formatINR,
  licenceBarIndex,
  type LicenceStep,
  type LicenceStepRole,
  type StudentCategory,
  type StudentStage,
} from '@pulikkal/shared';
import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { ADD_APP_NO_LABEL, NEEDS_APP_NO_TEXT, licenceCard, stepBarCaption } from '../lib/licence-step';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { fontFamily } from '../ui/fonts';
import { Sheet } from '../ui/Sheet';
import { StepBar } from '../ui/StepBar';
import { ClassesCard, type ClassesCardProps } from './ClassesCard';

export interface MoreItem {
  label: string;
  onPress: () => void;
  /** Drawn as `danger-outline` (docs/07 section 5.1): Archive and "Delete student" (D-120). */
  danger?: boolean;
  /** For an item that saves on the tap (Restore): offline, or a save on its way. */
  disabled?: boolean;
}

export interface StudentActionCardsProps {
  /** Null for a student with no classes (Licence Only), and while the class figures load. */
  classes: Omit<ClassesCardProps, 'disabled'> | null;
  payment: {
    balancePaise: number;
    /** Left out when this user may not take a payment: the balance is shown alone. */
    onTake?: () => void;
    /** Staff only. */
    onRemind?: () => void;
    reminding?: boolean;
  };
  /** Null for a student with no licence (Learning). */
  licence: {
    role: LicenceStepRole;
    student: {
      category: StudentCategory;
      stage: StudentStage;
      test_date: string | null;
      /** `undefined`: this role is not sent the number (see `licenceCard`). */
      licence_app_no?: string | null;
      licence_issued_on?: string | null;
    };
    onStep: (step: LicenceStep) => void;
    /** Staff: opens Edit details. */
    onAddAppNo?: () => void;
    /** The stage that is being saved now, for the spinner on its button. */
    savingStage?: StudentStage | null;
  } | null;
  /** An empty list draws no More button. */
  more: MoreItem[];
  /** Offline, archived or a save on its way: every button that saves is disabled. */
  disabled: boolean;
}

// The three action cards and More of a student page (D-116): Classes, Payment, Licence, stacked,
// each with one main button. Used by the staff profile and by the instructor's student view.
export function StudentActionCards({ classes, payment, licence, more, disabled }: StudentActionCardsProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const card = licence ? licenceCard(licence.student, licence.role) : null;
  const stage = licence?.student.stage;

  return (
    <>
      {classes ? <ClassesCard {...classes} disabled={disabled} /> : null}

      <Card style={styles.card}>
        <Text style={styles.title} maxFontSizeMultiplier={1.3} accessibilityRole="header">
          Payment
        </Text>
        <Text
          style={[styles.figure, payment.balancePaise > 0 && styles.figureDue]}
          maxFontSizeMultiplier={1.3}
        >
          {payment.balancePaise > 0 ? `Balance ${formatINR(payment.balancePaise)}` : 'Fully paid'}
        </Text>
        {payment.balancePaise > 0 && payment.onTake ? (
          <Button
            label="Take payment"
            variant="primary"
            size="md"
            fullWidth
            disabled={disabled}
            onPress={payment.onTake}
          />
        ) : null}
        {payment.balancePaise > 0 && payment.onRemind ? (
          <Button
            label="Send reminder"
            variant="secondary"
            size="md"
            fullWidth
            disabled={disabled}
            loading={payment.reminding}
            onPress={payment.onRemind}
          />
        ) : null}
      </Card>

      {licence && card && stage ? (
        <Card style={styles.card}>
          <Text style={styles.title} maxFontSizeMultiplier={1.3} accessibilityRole="header">
            Licence
          </Text>
          <StepBar
            steps={LICENCE_BAR}
            current={licenceBarIndex(stage)}
            failed={stage === 'test_failed'}
            caption={stepBarCaption(licence.student)}
          />
          {stage === 'licence_issued' ? (
            <Text style={styles.note} maxFontSizeMultiplier={1.3}>
              {`Licence issued on ${formatDate(licence.student.licence_issued_on ?? null)}.`}
            </Text>
          ) : null}
          {card.blocked ? (
            <>
              <Text style={styles.note} maxFontSizeMultiplier={1.3}>
                {NEEDS_APP_NO_TEXT}
              </Text>
              {card.blockedHelp ? (
                <Text style={styles.note} maxFontSizeMultiplier={1.3}>
                  {card.blockedHelp}
                </Text>
              ) : null}
              {licence.onAddAppNo ? (
                <Button
                  label={ADD_APP_NO_LABEL}
                  variant="primary"
                  size="md"
                  fullWidth
                  onPress={licence.onAddAppNo}
                />
              ) : null}
            </>
          ) : null}
          {card.steps.map((step, index) => (
            <Button
              key={step.stage}
              label={step.label}
              variant={index === 0 ? 'primary' : 'secondary'}
              size="md"
              fullWidth
              disabled={disabled}
              loading={licence.savingStage === step.stage}
              onPress={() => licence.onStep(step)}
            />
          ))}
        </Card>
      ) : null}

      {more.length > 0 ? (
        <Button label="More" variant="secondary" size="md" fullWidth onPress={() => setMoreOpen(true)} />
      ) : null}

      <Sheet
        visible={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More"
        footer={<Button label="Close" variant="ghost" fullWidth onPress={() => setMoreOpen(false)} />}
      >
        {more.map((item) => (
          <Button
            key={item.label}
            label={item.label}
            variant={item.danger ? 'danger-outline' : 'secondary'}
            size="md"
            fullWidth
            disabled={item.disabled}
            onPress={() => {
              setMoreOpen(false);
              item.onPress();
            }}
          />
        ))}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space[3],
  },
  title: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  figure: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  figureDue: {
    color: colors.red,
  },
  note: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
});
