import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { fontFamily } from './fonts';

export interface FieldProps {
  label?: string;
  required?: boolean;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string;
  help?: string;
  prefix?: string;
  multiline?: boolean;
  numberOfLines?: number;
  keyboardType?: KeyboardTypeOptions;
  editable?: boolean;
  maxLength?: number;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  secureTextEntry?: boolean;
  accessibilityLabel?: string;
  containerStyle?: StyleProp<ViewStyle>;
  onBlur?: () => void;
  onFocus?: () => void;
}

export function Field({
  label,
  required = false,
  value,
  onChangeText,
  placeholder,
  error,
  help,
  prefix,
  multiline = false,
  numberOfLines,
  keyboardType,
  editable = true,
  maxLength,
  autoCapitalize,
  autoCorrect,
  secureTextEntry,
  accessibilityLabel,
  containerStyle,
  onBlur,
  onFocus,
}: FieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text style={styles.label} maxFontSizeMultiplier={1.3}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}

      <View
        style={[
          styles.inputWrap,
          multiline && styles.inputWrapMultiline,
          focused && styles.inputWrapFocused,
          Boolean(error) && styles.inputWrapError,
          !editable && styles.inputWrapDisabled,
        ]}
      >
        {prefix ? (
          <Text style={styles.prefix} maxFontSizeMultiplier={1.3}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textSubtle}
          multiline={multiline}
          numberOfLines={numberOfLines}
          keyboardType={keyboardType}
          editable={editable}
          maxLength={maxLength}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          secureTextEntry={secureTextEntry}
          accessibilityLabel={accessibilityLabel ?? label}
          maxFontSizeMultiplier={1.3}
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          style={[
            styles.input,
            multiline && styles.inputMultiline,
            !editable && styles.inputDisabled,
          ]}
        />
      </View>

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
  inputWrap: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
  },
  inputWrapMultiline: {
    minHeight: 88,
    alignItems: 'flex-start',
    paddingVertical: space[2],
  },
  inputWrapFocused: {
    borderColor: colors.black,
  },
  inputWrapError: {
    borderColor: colors.red,
  },
  inputWrapDisabled: {
    backgroundColor: colors.muted,
  },
  prefix: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.fieldPhone.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
  },
  input: {
    flex: 1,
    fontFamily: fontFamily.sans,
    fontSize: typeScale.fieldPhone.sizePhone,
    color: colors.text,
    paddingVertical: space[2],
  },
  inputMultiline: {
    textAlignVertical: 'top',
    minHeight: 72,
  },
  inputDisabled: {
    color: colors.textMuted,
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
