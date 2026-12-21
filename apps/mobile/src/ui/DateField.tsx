import { formatDate } from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { fontFamily } from './fonts';

export interface DateFieldProps {
  label?: string;
  required?: boolean;
  value: string;
  onChange: (isoDate: string) => void;
  minimumDate?: string;
  maximumDate?: string;
  error?: string;
  help?: string;
  disabled?: boolean;
  placeholder?: string;
}

function parseIsoToDate(iso: string | undefined): Date | undefined {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

function dateToIsoIST(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DateField({
  label,
  required = false,
  value,
  onChange,
  minimumDate,
  maximumDate,
  error,
  help,
  disabled = false,
  placeholder = 'Choose date',
}: DateFieldProps) {
  const [open, setOpen] = useState(false);

  function handleChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') {
      setOpen(false);
    }
    if (event.type === 'set' && selected) {
      onChange(dateToIsoIST(selected));
    }
  }

  return (
    <View style={styles.container}>
      {label ? (
        <Text style={styles.label} maxFontSizeMultiplier={1.3}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}

      <Pressable
        onPress={() => {
          if (!disabled) setOpen(true);
        }}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${value ? formatDate(value) : placeholder}` : placeholder}
        style={({ pressed }) => [
          styles.trigger,
          pressed && !disabled && styles.triggerPressed,
          Boolean(error) && styles.triggerError,
          disabled && styles.triggerDisabled,
        ]}
      >
        <Text
          style={[styles.valueText, !value && styles.placeholderText]}
          maxFontSizeMultiplier={1.3}
        >
          {value ? formatDate(value) : placeholder}
        </Text>
      </Pressable>

      {open ? (
        <DateTimePicker
          value={parseIsoToDate(value) ?? new Date()}
          mode="date"
          display="default"
          minimumDate={parseIsoToDate(minimumDate)}
          maximumDate={parseIsoToDate(maximumDate)}
          onChange={handleChange}
        />
      ) : null}

      {error ? (
        <Text style={styles.error} accessibilityRole="alert" maxFontSizeMultiplier={1.3}>
          {error}
        </Text>
      ) : help ? (
        <Text style={styles.help} maxFontSizeMultiplier={1.3}>
          {help}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space[1] + 2,
  },
  label: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  required: {
    color: colors.red,
  },
  trigger: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
  },
  triggerPressed: {
    backgroundColor: colors.muted,
  },
  triggerError: {
    borderColor: colors.red,
  },
  triggerDisabled: {
    backgroundColor: colors.muted,
    opacity: 0.6,
  },
  valueText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.fieldPhone.sizePhone,
    color: colors.text,
  },
  placeholderText: {
    color: colors.textSubtle,
  },
  error: {
    fontFamily: fontFamily.sansMedium,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '500',
    color: colors.dangerText,
  },
  help: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
});
