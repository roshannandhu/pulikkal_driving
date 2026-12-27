import {
  ApiError,
  epTxn02RequestSchema,
  todayIST,
  toPaise,
  type Category,
  type ConfirmItem,
  type EpTxn02Request,
  type Method,
  type TxnType,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api, handleMobileApiError } from '../../../src/api';
import { sendWithActionKey, type ActionKeyMap } from '../../../src/lib/action-key';
import { useBackFallback, useGoBack } from '../../../src/lib/back-navigation';
import {
  choosePhoto,
  isTooLarge,
  takePhoto,
  toUploadBlob,
  type PickResult,
} from '../../../src/lib/image';
import { useIsOffline } from '../../../src/lib/online';
import { METHOD_LABEL } from '../../../src/lib/receipt';
import { parseLitresMilli } from '../../../src/lib/vehicle-log';
import { hapticError, hapticSuccess } from '../../../src/motion/haptics';
import { PressScale } from '../../../src/motion/PressScale';
import { SuccessCheck } from '../../../src/motion/SuccessCheck';
import { getCurrentBranchSlug } from '../../../src/session';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { DateField } from '../../../src/ui/DateField';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { fontFamily } from '../../../src/ui/fonts';
import { Sheet } from '../../../src/ui/Sheet';
import { Skeleton } from '../../../src/ui/Skeleton';
import { toast } from '../../../src/ui/Toast';

const METHODS: Method[] = ['cash', 'upi', 'bank', 'other'];
const VEHICLE_RE = /^[A-Z0-9]{4,12}$/;
const MAX_AMOUNT_PAISE = 100_000_000;

interface PickedBill {
  uri: string;
  blob: Blob;
  fileName: string;
  uploadedKey: string | null;
}

interface FieldErrors {
  category?: string;
  amount?: string;
  date?: string;
  note?: string;
  vehicle?: string;
  litres?: string;
  odometer?: string;
  station?: string;
  photo?: string;
}

function normalizeVehicle(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

// MOB-TXN-FORM (docs/10 §6 & §7, BR-TXN-01 to BR-TXN-03, D-082, D-084, D-085, D-086).
export default function NewTransactionScreen() {
  const goBack = useGoBack('/(staff)/(tabs)/money');
  useBackFallback('/(staff)/(tabs)/money');
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const today = todayIST();

  const [txnType, setTxnType] = useState<TxnType>('expense');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [amountText, setAmountText] = useState('');
  const [txnDate, setTxnDate] = useState(today);
  const [method, setMethod] = useState<Method>('cash');
  const [note, setNote] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [litresText, setLitresText] = useState('');
  const [odometerText, setOdometerText] = useState('');
  const [station, setStation] = useState('');
  const [photo, setPhoto] = useState<PickedBill | null>(null);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [cameraDenied, setCameraDenied] = useState(false);
  const [uploadFailedOpen, setUploadFailedOpen] = useState(false);
  const [uploadFailedText, setUploadFailedText] = useState('Photo could not be uploaded.');
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmItem[] | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [savePhase, setSavePhase] = useState<'idle' | 'uploading' | 'saving' | 'saved'>('idle');

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());
  const backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (backTimer.current) clearTimeout(backTimer.current);
    };
  }, []);

  const categoriesQuery = useQuery({
    queryKey: ['b', branchSlug, 'expense-categories', 'active'],
    queryFn: () => api.epTxn05({ active: 'yes' }),
    enabled: Boolean(branchSlug),
  });

  const vehiclesQuery = useQuery({
    queryKey: ['b', branchSlug, 'vehicles'],
    queryFn: () => api.epTxn08(),
    enabled: Boolean(branchSlug),
  });

  // BR-TXN-03: salary entries are created only through the salary endpoint, and the payments of a
  // paperwork job only through the job (D-108), so neither category is offered.
  const categories: Category[] = (categoriesQuery.data?.items ?? [])
    .filter(
      (c) => c.active && c.type === txnType && c.system_key !== 'salary' && c.system_key !== 'paperwork',
    )
    .sort((a, b) => a.sort_order - b.sort_order);

  const selectedCategory =
    categories.find((c) => c.id === categoryId) ?? categories[0] ?? null;
  const isPetrol = selectedCategory?.system_key === 'petrol';
  const vehicles = vehiclesQuery.data?.items ?? [];
  const normalizedVehicle = normalizeVehicle(vehicleNo);
  const matchedVehicle = vehicles.find((v) => v.vehicle_no === normalizedVehicle);

  const busy = savePhase === 'uploading' || savePhase === 'saving';
  const dirty =
    savePhase !== 'saved' &&
    (amountText.trim() !== '' ||
      note.trim() !== '' ||
      txnDate !== today ||
      photo !== null ||
      vehicleNo.trim() !== '' ||
      litresText.trim() !== '' ||
      odometerText.trim() !== '' ||
      station.trim() !== '');

  const allowLeave = usePreventRemove(busy || dirty, ({ repeat }) => {
    if (busy) return;
    Alert.alert('Discard changes?', undefined, [
      { text: 'Go back', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          allowLeave();
          repeat();
        },
      },
    ]);
  });

  function switchType(next: TxnType) {
    if (next === txnType) return;
    setTxnType(next);
    setCategoryId(null);
    setErrors({});
  }

  function clearError(field: keyof FieldErrors) {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  }

  async function handlePickPhoto(source: 'camera' | 'gallery') {
    if (pickingPhoto || busy) return;
    setPickingPhoto(true);
    setCameraDenied(false);
    clearError('photo');
    try {
      const picked: PickResult = source === 'camera' ? await takePhoto() : await choosePhoto();
      if (picked.kind === 'denied') {
        setCameraDenied(true);
        return;
      }
      if (picked.kind === 'cancelled') return;
      const blob = await toUploadBlob(picked);
      if (isTooLarge(blob.size)) {
        const msg = 'This picture is larger than 5 MB. Choose a smaller one.';
        setErrors((prev) => ({ ...prev, photo: msg }));
        toast.error(msg);
        return;
      }
      setPhoto({
        uri: picked.uri,
        blob,
        fileName: `bill-${today}.jpg`,
        uploadedKey: null,
      });
    } catch {
      const msg = 'Could not read that photo.';
      setErrors((prev) => ({ ...prev, photo: msg }));
      toast.error(msg);
    } finally {
      setPickingPhoto(false);
    }
  }

  function buildRequestBody(
    billKey: string | undefined,
    confirm?: string[],
  ): { body?: EpTxn02Request; nextErrors: FieldErrors } {
    const nextErrors: FieldErrors = {};

    if (!selectedCategory) {
      nextErrors.category = 'Choose a category.';
    }

    const parsedPaise = toPaise(amountText.trim());
    if (parsedPaise === null) {
      nextErrors.amount = 'Enter a valid amount (up to 2 decimal places).';
    } else if (parsedPaise <= 0) {
      nextErrors.amount = 'Amount must be greater than ₹0.';
    } else if (parsedPaise > MAX_AMOUNT_PAISE) {
      nextErrors.amount = 'Amount is too large.';
    }
    const amountPaise = parsedPaise ?? 0;

    if (!txnDate || txnDate > today) {
      nextErrors.date = 'Date cannot be in the future.';
    }

    let finalVehicle: string | undefined;
    let litresMilli: number | undefined;
    let odometerKm: number | undefined;
    let finalStation: string | undefined;

    if (isPetrol) {
      if (!VEHICLE_RE.test(normalizedVehicle)) {
        nextErrors.vehicle = 'Enter a vehicle number (4 to 12 letters and digits).';
      } else {
        finalVehicle = normalizedVehicle;
      }

      const parsedLitres = parseLitresMilli(litresText);
      if (parsedLitres === null) {
        nextErrors.litres = 'Enter litres above 0 (up to 3 decimals).';
      } else {
        litresMilli = parsedLitres;
      }

      if (odometerText.trim() !== '') {
        if (!/^\d+$/.test(odometerText.trim())) {
          nextErrors.odometer = 'Enter whole kilometres.';
        } else {
          odometerKm = Number(odometerText.trim());
        }
      }

      if (station.trim() !== '') {
        finalStation = station.trim();
      }
    }

    if (Object.keys(nextErrors).length > 0 || !selectedCategory) {
      return { nextErrors };
    }

    const candidate: EpTxn02Request = {
      type: txnType,
      category_id: selectedCategory.id,
      amount_paise: amountPaise,
      txn_date: txnDate,
      method,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(billKey ? { bill_key: billKey } : {}),
      ...(finalVehicle ? { vehicle_no: finalVehicle } : {}),
      ...(litresMilli !== undefined ? { litres_milli: litresMilli } : {}),
      ...(odometerKm !== undefined ? { odometer_km: odometerKm } : {}),
      ...(finalStation ? { station: finalStation } : {}),
      ...(confirm && confirm.length > 0 ? { confirm } : {}),
    };

    const parsed = epTxn02RequestSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'amount_paise') nextErrors.amount = issue.message;
        else if (key === 'txn_date') nextErrors.date = issue.message;
        else if (key === 'note') nextErrors.note = issue.message;
        else if (key === 'vehicle_no') nextErrors.vehicle = issue.message;
        else if (key === 'litres_milli') nextErrors.litres = issue.message;
        else if (key === 'odometer_km') nextErrors.odometer = issue.message;
        else if (key === 'station') nextErrors.station = issue.message;
      }
      return { nextErrors };
    }

    return { body: parsed.data, nextErrors: {} };
  }

  async function submit(options: { skipPhoto?: boolean; confirm?: string[] } = {}) {
    if (inFlight.current || busy || offline) return;

    const previewCheck = buildRequestBody(photo?.uploadedKey ?? undefined, options.confirm);
    if (!previewCheck.body) {
      setErrors(previewCheck.nextErrors);
      hapticError();
      return;
    }

    setErrors({});
    setUploadFailedOpen(false);
    setPendingConfirm(null);
    inFlight.current = true;

    let resolvedBillKey: string | undefined = options.skipPhoto
      ? undefined
      : (photo?.uploadedKey ?? undefined);

    try {
      if (photo && !photo.uploadedKey && !options.skipPhoto) {
        setSavePhase('uploading');
        try {
          const uploaded = await api.epFile01(photo.blob, 'bill', photo.fileName);
          resolvedBillKey = uploaded.key;
          setPhoto((prev) => (prev ? { ...prev, uploadedKey: uploaded.key } : prev));
        } catch (uploadErr) {
          hapticError();
          if (
            uploadErr instanceof ApiError &&
            (uploadErr.code === 'FILE_TOO_LARGE' || uploadErr.code === 'FILE_TYPE')
          ) {
            setErrors((prev) => ({ ...prev, photo: uploadErr.message }));
            toast.error(uploadErr.message);
            setSavePhase('idle');
            return;
          }
          setUploadFailedText(
            uploadErr instanceof ApiError ? uploadErr.message : 'Photo could not be uploaded.',
          );
          setUploadFailedOpen(true);
          setSavePhase('idle');
          return;
        }
      }

      const finalCheck = buildRequestBody(resolvedBillKey, options.confirm);
      if (!finalCheck.body) {
        setErrors(finalCheck.nextErrors);
        setSavePhase('idle');
        return;
      }
      const body = finalCheck.body;

      setSavePhase('saving');
      await sendWithActionKey(keys.current, 'txn', body, (key) =>
        api.epTxn02(body, { idempotencyKey: key }),
      );

      setSavePhase('saved');
      hapticSuccess();
      toast.success('Saved');
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'vehicles'] });
      allowLeave();
      backTimer.current = setTimeout(() => {
        goBack();
      }, 350);
    } catch (err) {
      hapticError();
      setSavePhase('idle');
      handleMobileApiError(err, {
        onFieldErrors: (fields) => {
          setErrors({
            category: fields.category_id,
            amount: fields.amount_paise,
            date: fields.txn_date,
            note: fields.note,
            vehicle: fields.vehicle_no,
            litres: fields.litres_milli,
            odometer: fields.odometer_km,
            station: fields.station,
          });
        },
        onConfirmRequired: (items) => setPendingConfirm(items),
        onForbidden: () => {
          allowLeave();
          goBack();
        },
      });
    } finally {
      inFlight.current = false;
    }
  }

  const stackHeader = <Stack.Screen options={{ headerTitle: 'Add entry' }} />;

  if (categoriesQuery.isLoading) {
    return (
      <View style={styles.screen}>
        {stackHeader}
        <View style={styles.content}>
          <Skeleton height={48} />
          <Skeleton height={90} />
          <Skeleton height={56} />
          <Skeleton height={56} />
        </View>
      </View>
    );
  }

  if (categoriesQuery.isError) {
    return (
      <View style={styles.screen}>
        {stackHeader}
        <View style={styles.content}>
          <EmptyState
            message={
              categoriesQuery.error instanceof ApiError
                ? categoriesQuery.error.message
                : 'Could not load categories.'
            }
            actionLabel="Retry"
            onAction={() => void categoriesQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  const saveLabel =
    savePhase === 'uploading'
      ? 'Uploading photo…'
      : savePhase === 'saving'
        ? 'Saving…'
        : savePhase === 'saved'
          ? 'Saved'
          : 'Save';

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {stackHeader}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {savePhase === 'saved' ? (
          <Card style={styles.savedCard}>
            <SuccessCheck size={28} />
            <Text style={styles.savedLabel} maxFontSizeMultiplier={1.3}>
              Saved
            </Text>
          </Card>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.label} maxFontSizeMultiplier={1.3}>
            Type
          </Text>
          <View style={styles.segmentRow}>
            {(
              [
                { key: 'expense', label: 'Expense' },
                { key: 'income', label: 'Other income' },
              ] as const
            ).map((opt) => {
              const active = txnType === opt.key;
              return (
                <PressScale
                  key={opt.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => switchType(opt.key)}
                  style={[styles.segmentBtn, active && styles.segmentBtnOn]}
                >
                  <Text
                    style={[styles.segmentText, active && styles.segmentTextOn]}
                    maxFontSizeMultiplier={1.3}
                  >
                    {opt.label}
                  </Text>
                </PressScale>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.label} maxFontSizeMultiplier={1.3}>
            Category *
          </Text>
          {categories.length === 0 ? (
            <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
              No active categories for this type. Add one on the web app.
            </Text>
          ) : (
            <View style={styles.chipWrap}>
              {categories.map((cat) => {
                const active = selectedCategory?.id === cat.id;
                return (
                  <PressScale
                    key={cat.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setCategoryId(cat.id);
                      clearError('category');
                    }}
                    style={[styles.choiceChip, active && styles.choiceChipOn]}
                  >
                    <Text
                      style={[styles.choiceText, active && styles.choiceTextOn]}
                      maxFontSizeMultiplier={1.3}
                    >
                      {cat.name}
                    </Text>
                  </PressScale>
                );
              })}
            </View>
          )}
          {errors.category ? (
            <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
              {errors.category}
            </Text>
          ) : null}
        </View>

        <Field
          label="Amount"
          required
          prefix="₹"
          keyboardType="decimal-pad"
          placeholder="0"
          value={amountText}
          onChangeText={(text) => {
            setAmountText(text);
            clearError('amount');
          }}
          error={errors.amount}
        />

        <DateField
          label="Date"
          required
          value={txnDate}
          maximumDate={today}
          onChange={(next) => {
            setTxnDate(next);
            clearError('date');
          }}
          error={errors.date}
        />

        <View style={styles.section}>
          <Text style={styles.label} maxFontSizeMultiplier={1.3}>
            Method *
          </Text>
          <View style={styles.chipWrap}>
            {METHODS.map((m) => {
              const active = method === m;
              return (
                <PressScale
                  key={m}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setMethod(m)}
                  style={[styles.choiceChip, active && styles.choiceChipOn]}
                >
                  <Text
                    style={[styles.choiceText, active && styles.choiceTextOn]}
                    maxFontSizeMultiplier={1.3}
                  >
                    {METHOD_LABEL[m]}
                  </Text>
                </PressScale>
              );
            })}
          </View>
        </View>

        {isPetrol ? (
          <Card style={styles.petrolCard}>
            <Text style={styles.petrolTitle} maxFontSizeMultiplier={1.3}>
              Petrol details
            </Text>

            {vehicles.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.subLabel} maxFontSizeMultiplier={1.3}>
                  Known vehicles
                </Text>
                <View style={styles.chipWrap}>
                  {vehicles.map((v) => {
                    const active = normalizedVehicle === v.vehicle_no;
                    return (
                      <PressScale
                        key={v.vehicle_no}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          setVehicleNo(v.vehicle_no);
                          clearError('vehicle');
                        }}
                        style={[styles.choiceChip, active && styles.choiceChipOn]}
                      >
                        <Text
                          style={[styles.choiceText, active && styles.choiceTextOn]}
                          maxFontSizeMultiplier={1.3}
                        >
                          {v.vehicle_no}
                        </Text>
                      </PressScale>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Field
              label="Vehicle number"
              required
              autoCapitalize="characters"
              placeholder="KL10AB1234"
              value={vehicleNo}
              onChangeText={(text) => {
                setVehicleNo(text);
                clearError('vehicle');
              }}
              error={errors.vehicle}
              help="4 to 12 letters and digits, spaces removed automatically."
            />

            <Field
              label="Litres"
              required
              keyboardType="decimal-pad"
              placeholder="0.00"
              value={litresText}
              onChangeText={(text) => {
                setLitresText(text);
                clearError('litres');
              }}
              error={errors.litres}
            />

            <Field
              label="Odometer (km)"
              keyboardType="number-pad"
              placeholder="Optional"
              value={odometerText}
              onChangeText={(text) => {
                setOdometerText(text);
                clearError('odometer');
              }}
              error={errors.odometer}
              help={
                matchedVehicle?.last_odometer_km != null
                  ? `Last reading: ${matchedVehicle.last_odometer_km} km`
                  : undefined
              }
            />

            <Field
              label="Station"
              placeholder="Optional"
              value={station}
              onChangeText={(text) => {
                setStation(text);
                clearError('station');
              }}
              error={errors.station}
              maxLength={100}
            />
          </Card>
        ) : null}

        <Field
          label="Note"
          placeholder="Optional note"
          value={note}
          onChangeText={(text) => {
            setNote(text);
            clearError('note');
          }}
          error={errors.note}
          multiline
          numberOfLines={3}
          maxLength={500}
        />

        <View style={styles.section}>
          <Text style={styles.label} maxFontSizeMultiplier={1.3}>
            Bill photo
          </Text>
          {photo ? (
            <Card style={styles.photoCard}>
              <Image
                source={{ uri: photo.uri }}
                style={styles.photoPreview}
                resizeMode="cover"
                accessibilityLabel="Selected bill photo"
              />
              <Button
                label="Remove photo"
                variant="danger-outline"
                fullWidth
                disabled={busy}
                onPress={() => {
                  setPhoto(null);
                  clearError('photo');
                }}
              />
            </Card>
          ) : (
            <View style={styles.photoBtnRow}>
              <View style={styles.photoBtnCell}>
                <Button
                  label="Take photo"
                  variant="secondary"
                  fullWidth
                  loading={pickingPhoto}
                  disabled={busy || pickingPhoto}
                  onPress={() => void handlePickPhoto('camera')}
                />
              </View>
              <View style={styles.photoBtnCell}>
                <Button
                  label="Choose photo"
                  variant="secondary"
                  fullWidth
                  disabled={busy || pickingPhoto}
                  onPress={() => void handlePickPhoto('gallery')}
                />
              </View>
            </View>
          )}
          {cameraDenied ? (
            <Card style={styles.deniedCard}>
              <Text style={styles.deniedText} maxFontSizeMultiplier={1.3}>
                Camera access is needed to photograph bills. You can choose a photo from your
                gallery or allow camera access in Settings.
              </Text>
              <Button
                label="Open settings"
                variant="secondary"
                fullWidth
                onPress={() => void Linking.openSettings()}
              />
            </Card>
          ) : null}
          {errors.photo ? (
            <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
              {errors.photo}
            </Text>
          ) : null}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label={saveLabel}
          variant="primary"
          fullWidth
          loading={busy}
          disabled={offline || busy || savePhase === 'saved' || !selectedCategory}
          onPress={() => void submit()}
        />
      </View>

      <Sheet
        visible={uploadFailedOpen}
        onClose={() => setUploadFailedOpen(false)}
        title="Photo could not be uploaded"
        footer={
          <>
            <Button
              label="Retry"
              variant="primary"
              fullWidth
              disabled={offline || busy}
              onPress={() => void submit()}
            />
            <Button
              label="Save without photo"
              variant="secondary"
              fullWidth
              disabled={offline || busy}
              onPress={() => void submit({ skipPhoto: true })}
            />
            <Button
              label="Go back"
              variant="secondary"
              fullWidth
              onPress={() => setUploadFailedOpen(false)}
            />
          </>
        }
      >
        <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
          {uploadFailedText} Nothing has been saved yet. Choose Retry or Save without photo.
        </Text>
      </Sheet>

      <Sheet
        visible={pendingConfirm !== null}
        onClose={() => setPendingConfirm(null)}
        title="Please confirm"
        footer={
          <>
            <Button
              label="Continue anyway"
              variant="primary"
              fullWidth
              disabled={offline || busy}
              onPress={() => {
                if (!pendingConfirm) return;
                void submit({ confirm: pendingConfirm.map((item) => item.code) });
              }}
            />
            <Button
              label="Go back"
              variant="secondary"
              fullWidth
              onPress={() => setPendingConfirm(null)}
            />
          </>
        }
      >
        <View style={styles.confirmList}>
          {(pendingConfirm ?? []).map((item) => (
            <Text key={item.code} style={styles.sheetText} maxFontSizeMultiplier={1.3}>
              {item.message}
            </Text>
          ))}
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: space[4],
    gap: space[4],
    paddingBottom: space[8],
  },
  savedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
  },
  savedLabel: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.successText,
  },
  section: {
    gap: space[2],
  },
  label: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  subLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[3],
  },
  segmentBtnOn: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  segmentText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  segmentTextOn: {
    color: colors.white,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  choiceChip: {
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceChipOn: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  choiceText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  choiceTextOn: {
    color: colors.white,
  },
  petrolCard: {
    gap: space[3],
  },
  petrolTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  photoBtnCell: {
    flex: 1,
  },
  photoCard: {
    gap: space[3],
  },
  photoPreview: {
    width: '100%',
    height: 180,
    borderRadius: radius.sm,
    backgroundColor: colors.subtle,
  },
  deniedCard: {
    gap: space[2],
    backgroundColor: colors.warningSoft,
  },
  deniedText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.warningText,
  },
  errorText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.dangerText,
  },
  footer: {
    padding: space[4],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  confirmList: {
    gap: space[2],
  },
});
