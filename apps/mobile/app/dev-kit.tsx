import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { IS_MOCK_MODE } from '../src/api';
import { ClassTick } from '../src/motion/ClassTick';
import { CountUpText } from '../src/motion/CountUpText';
import { CourseComplete } from '../src/motion/CourseComplete';
import { ListStagger } from '../src/motion/ListStagger';
import { LoginIntro } from '../src/motion/LoginIntro';
import { SuccessCheck } from '../src/motion/SuccessCheck';
import { useReduceMotionSetting } from '../src/motion/reduce';
import { Badge } from '../src/ui/Badge';
import { Banner } from '../src/ui/Banner';
import { Button } from '../src/ui/Button';
import { Card } from '../src/ui/Card';
import { DateField } from '../src/ui/DateField';
import { EmptyState } from '../src/ui/EmptyState';
import { Field } from '../src/ui/Field';
import { Gauge } from '../src/ui/Gauge';
import { Ring } from '../src/ui/Ring';
import { Sheet } from '../src/ui/Sheet';
import { Skeleton } from '../src/ui/Skeleton';
import { toast } from '../src/ui/Toast';
import { fontFamily } from '../src/ui/fonts';

export default function DevKitScreen() {
  const [inAppReduced, setInAppReduced] = useReduceMotionSetting();
  const [textValue, setTextValue] = useState('');
  const [moneyValue, setMoneyValue] = useState('5000');
  const [dateValue, setDateValue] = useState('2026-12-20');
  const [activeChip, setActiveChip] = useState<'all' | 'learning'>('all');
  const [sheetOpen, setSheetOpen] = useState(false);

  const [classCount, setClassCount] = useState(12);
  const [tickKey, setTickKey] = useState(0);
  const [tickDir, setTickDir] = useState<'up' | 'down' | null>(null);
  const [checkKey, setCheckKey] = useState(0);
  const [countKey, setCountKey] = useState(0);
  const [introKey, setIntroKey] = useState(0);
  const [gaugeKey, setGaugeKey] = useState(0);
  const [showComplete, setShowComplete] = useState(false);

  if (!IS_MOCK_MODE) {
    return <Redirect href="/" />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.heading} maxFontSizeMultiplier={1.3}>
        Component kit (mock mode)
      </Text>

      <Card>
        <View style={styles.switchRow}>
          <Text style={styles.sectionTitleInline} maxFontSizeMultiplier={1.3}>
            Reduce animations
          </Text>
          <Switch
            value={inAppReduced}
            onValueChange={setInAppReduced}
            accessibilityLabel="Reduce animations"
          />
        </View>
      </Card>

      <Banner message="No internet connection" tone="danger" />

      <Card>
        <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
          Rings & Class Tick (M-ring-draw, M-class-tick)
        </Text>
        <View style={styles.rowWrap}>
          <Ring completed={5} total={25} size="sm" />
          <Ring completed={12} total={25} size="row" />
          <Ring completed={25} total={25} size="md" />
        </View>
        <View style={styles.center}>
          <ClassTick completed={classCount} total={25} size="lg" direction={tickDir} tickKey={tickKey} />
        </View>
        <View style={styles.rowWrap}>
          <Button
            label="-1"
            variant="secondary"
            onPress={() => {
              setClassCount((c) => Math.max(0, c - 1));
              setTickDir('down');
              setTickKey((k) => k + 1);
              setShowComplete(false);
            }}
          />
          <Button
            label="+1 class"
            variant="primary"
            onPress={() => {
              setClassCount((c) => {
                const next = Math.min(25, c + 1);
                if (next === 25) setShowComplete(true);
                return next;
              });
              setTickDir('up');
              setTickKey((k) => k + 1);
            }}
          />
          <Button
            label="Replay complete"
            variant="dark"
            onPress={() => setShowComplete((v) => !v)}
          />
        </View>
        <CourseComplete visible={showComplete} />
      </Card>

      <Card variant="dark">
        <Text style={styles.darkHeading} maxFontSizeMultiplier={1.3}>
          Gauge (M-gauge-sweep)
        </Text>
        <Gauge ratio={0.68} label="Collection" animateKey={gaugeKey} />
        <View style={styles.spacer} />
        <Button label="Replay gauge" variant="secondary" onPress={() => setGaugeKey((k) => k + 1)} />
      </Card>

      <Card>
        <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
          Motion patterns
        </Text>
        <View style={styles.stack}>
          <View style={styles.rowCenter}>
            <CountUpText value={125000} animateKey={countKey} style={styles.kpi} />
            <Button label="Replay count" variant="secondary" size="sm" onPress={() => setCountKey((k) => k + 1)} />
          </View>
          <View style={styles.rowCenter}>
            <SuccessCheck size={36} playKey={checkKey} />
            <Button label="Replay check" variant="secondary" size="sm" onPress={() => setCheckKey((k) => k + 1)} />
          </View>
          <View style={styles.rowCenter}>
            <LoginIntro playKey={introKey}>
              <Text style={styles.bodyText} maxFontSizeMultiplier={1.3}>
                Pulikkal Motor (M-login-intro)
              </Text>
            </LoginIntro>
            <Button label="Replay intro" variant="secondary" size="sm" onPress={() => setIntroKey((k) => k + 1)} />
          </View>
          <Button label="Open bottom sheet" variant="dark" onPress={() => setSheetOpen(true)} />
          <View style={styles.rowWrap}>
            <Button label="Success toast" variant="whatsapp" size="sm" onPress={() => toast.success('Class 13 of 25 saved')} />
            <Button label="Error toast" variant="danger-outline" size="sm" onPress={() => toast.error('Could not save')} />
          </View>
          {[0, 1, 2].map((i) => (
            <ListStagger key={`${countKey}-${i}`} index={i}>
              <View style={styles.staggerRow}>
                <Text style={styles.bodyText} maxFontSizeMultiplier={1.3}>
                  Stagger row {i + 1}
                </Text>
              </View>
            </ListStagger>
          ))}
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
          Buttons
        </Text>
        <View style={styles.stack}>
          <Button label="Primary button" variant="primary" onPress={() => {}} />
          <Button label="Dark button" variant="dark" onPress={() => {}} />
          <Button label="Secondary button" variant="secondary" onPress={() => {}} />
          <Button label="Ghost button" variant="ghost" onPress={() => {}} />
          <Button label="Danger outline" variant="danger-outline" onPress={() => {}} />
          <Button label="WhatsApp button" variant="whatsapp" onPress={() => {}} />
          <Button label="Loading state" variant="primary" loading onPress={() => {}} />
          <Button label="Disabled state" variant="secondary" disabled onPress={() => {}} />
          <Button label="+1 class done" variant="primary" size="xl" fullWidth onPress={() => {}} />
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
          Fields & Date
        </Text>
        <View style={styles.stack}>
          <Field
            label="Student name"
            required
            placeholder="Enter full name"
            value={textValue}
            onChangeText={setTextValue}
            help="2 to 80 characters"
          />
          <Field
            label="Amount"
            prefix="₹"
            keyboardType="numeric"
            value={moneyValue}
            onChangeText={setMoneyValue}
          />
          <Field
            label="Phone number"
            prefix="+91"
            value="98470"
            onChangeText={() => {}}
            error="Enter a 10-digit mobile number starting with 6, 7, 8 or 9."
          />
          <DateField label="Class date" value={dateValue} onChange={setDateValue} />
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
          Badges & Chips
        </Text>
        <View style={styles.rowWrap}>
          <Badge label="Neutral" tone="neutral" />
          <Badge label="Balance due" tone="danger" />
          <Badge label="Paid" tone="success" />
          <Badge label="Test soon" tone="warning" />
          <Badge label="Learning" tone="info" />
          <Badge label="Queued" tone="whatsapp" />
          <Badge label="Dark" tone="dark" />
        </View>
        <View style={styles.rowWrap}>
          <Badge label="All" chip active={activeChip === 'all'} onPress={() => setActiveChip('all')} />
          <Badge
            label="Learning"
            chip
            active={activeChip === 'learning'}
            onPress={() => setActiveChip('learning')}
          />
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
          Skeleton & Empty state
        </Text>
        <View style={styles.stack}>
          <Skeleton height={20} width="60%" />
          <Skeleton height={14} width="90%" />
          <Skeleton height={44} width={44} circle />
        </View>
        <EmptyState
          message="No students match"
          subtitle="Try clearing the search or filter."
          actionLabel="Clear filters"
          onAction={() => {}}
        />
      </Card>

      <Sheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Sample bottom sheet"
        footer={
          <Button label="Close" variant="primary" fullWidth onPress={() => setSheetOpen(false)} />
        }
      >
        <Text style={styles.bodyText} maxFontSizeMultiplier={1.3}>
          This sheet slides up with M-sheet and responds to the Android Back button.
        </Text>
      </Sheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: space[4],
    gap: space[4],
    paddingBottom: space[10],
  },
  heading: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.pageTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  sectionTitle: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
    marginBottom: space[3],
  },
  sectionTitleInline: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  stack: {
    gap: space[3],
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    marginBottom: space[2],
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  center: {
    alignItems: 'center',
    marginVertical: space[3],
  },
  spacer: {
    height: space[3],
  },
  darkHeading: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.white,
    marginBottom: space[2],
  },
  kpi: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.kpi.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  bodyText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.text,
  },
  staggerRow: {
    padding: space[3],
    borderRadius: radius.sm,
    backgroundColor: colors.subtle,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
