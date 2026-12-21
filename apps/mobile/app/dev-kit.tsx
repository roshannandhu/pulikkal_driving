import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { IS_MOCK_MODE } from '../src/api';
import { Badge } from '../src/ui/Badge';
import { Banner } from '../src/ui/Banner';
import { Button } from '../src/ui/Button';
import { Card } from '../src/ui/Card';
import { DateField } from '../src/ui/DateField';
import { EmptyState } from '../src/ui/EmptyState';
import { Field } from '../src/ui/Field';
import { Skeleton } from '../src/ui/Skeleton';
import { fontFamily } from '../src/ui/fonts';

export default function DevKitScreen() {
  const [textValue, setTextValue] = useState('');
  const [moneyValue, setMoneyValue] = useState('5000');
  const [dateValue, setDateValue] = useState('2026-12-20');
  const [activeChip, setActiveChip] = useState<'all' | 'learning'>('all');

  if (!IS_MOCK_MODE) {
    return <Redirect href="/" />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.heading} maxFontSizeMultiplier={1.3}>
        Component kit (mock mode)
      </Text>

      <Banner message="No internet connection" tone="danger" />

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
          <DateField
            label="Class date"
            value={dateValue}
            onChange={setDateValue}
          />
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

      <Card variant="dark">
        <Text style={styles.darkText} maxFontSizeMultiplier={1.3}>
          Dark card variant — Pulikkal Motor Driving School
        </Text>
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
  stack: {
    gap: space[3],
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    marginBottom: space[2],
  },
  darkText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    color: colors.white,
  },
});
