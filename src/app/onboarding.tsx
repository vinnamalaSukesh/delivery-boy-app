import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardTypeOptions, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, ApiError } from '@/lib/api';
import { uploadImage } from '@/lib/uploadFile';
import { useSessionStore } from '@/store/session';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip } from '@/components/ui';
import { colors } from '@/theme';
import { Onboarding, VEHICLE_TYPES } from '@/types/onboarding';

type Draft = Record<string, string>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const toIso = (d: string) => `${d}T00:00:00Z`;
const fromIso = (d: string | null) => (d ? d.slice(0, 10) : '');

function draftFrom(d: Onboarding): Draft {
  return {
    selfie_photo: d.selfie_photo ?? '',
    address_line: d.kyc_address?.address_line ?? '',
    address_city: d.kyc_address?.city ?? d.city ?? '',
    address_state: d.kyc_address?.state ?? '',
    address_pincode: d.kyc_address?.pincode ?? '',
    emergency_name: d.emergency_contact?.name ?? '',
    emergency_phone: d.emergency_contact?.phone ?? '',
    emergency_relation: d.emergency_contact?.relation ?? '',
    aadhaar_number: '', // the server only returns it masked, so it is retyped if it needs changing
    aadhaar_photo: d.aadhaar_photo ?? '',
    pan_number: d.pan_number ?? '',
    pan_photo: d.pan_photo ?? '',
    vehicle_type: d.vehicle_type ?? '',
    vehicle_number: d.vehicle_number ?? '',
    rc_photo: d.rc_photo ?? '',
    driving_license_number: d.driving_license_number ?? '',
    driving_license_expiry: fromIso(d.driving_license_expiry),
    driving_license: d.driving_license ?? '',
    driving_license_back: d.driving_license_back ?? '',
    insurance_photo: d.insurance_photo ?? '',
    vehicle_insurance_expiry: fromIso(d.vehicle_insurance_expiry),
    bank_holder: d.bank?.account_holder_name ?? '',
    bank_account_number: '', // masked by the server, retyped if it needs changing
    bank_ifsc: d.bank?.ifsc_code ?? '',
    bank_name: d.bank?.bank_name ?? '',
    bank_upi: d.bank?.upi_id ?? '',
  };
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mb-5 rounded-3xl bg-surface p-5 shadow-lg shadow-ink/10">
      <Text className="mb-4 text-lg font-bold text-ink">{title}</Text>
      {children}
    </View>
  );
}

function Input({
  label, value, onChange, flagged, keyboardType, capitalize = 'none', placeholder,
}: {
  label: string; value: string; onChange: (v: string) => void; flagged?: boolean;
  keyboardType?: KeyboardTypeOptions; capitalize?: 'none' | 'characters' | 'words'; placeholder?: string;
}) {
  return (
    <View className="mb-3">
      <Text className={`mb-1 text-xs font-semibold ${flagged ? 'text-danger' : 'text-muted'}`}>
        {label}{flagged ? ' — please fix' : ''}
      </Text>
      <TextInput
        className={`rounded-2xl border bg-background px-4 py-3.5 text-base text-ink ${flagged ? 'border-danger' : 'border-border'}`}
        placeholderTextColor={colors.subtle}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType}
        autoCapitalize={capitalize}
        placeholder={placeholder ?? label}
      />
    </View>
  );
}

function PhotoField({
  label, url, flagged, uploading, onPick,
}: { label: string; url: string; flagged?: boolean; uploading: boolean; onPick: () => void }) {
  return (
    <View className="mb-3">
      <Text className={`mb-1 text-xs font-semibold ${flagged ? 'text-danger' : 'text-muted'}`}>
        {label}{flagged ? ' — please fix' : ''}
      </Text>
      <TouchableOpacity
        onPress={onPick}
        disabled={uploading}
        className={`h-36 items-center justify-center overflow-hidden rounded-2xl border border-dashed bg-background ${flagged ? 'border-danger' : 'border-subtle'}`}
      >
        {uploading ? (
          <ActivityIndicator color={colors.primary.DEFAULT} />
        ) : url ? (
          <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        ) : (
          <View className="items-center gap-1">
            <Ionicons name="camera-outline" size={28} color={colors.primary.DEFAULT} />
            <Text className="text-sm font-medium text-muted">Tap to add photo</Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}

export default function OnboardingScreen() {
  const router = useRouter();
  const accessToken = useSessionStore((s) => s.accessToken);
  const setOnboardingStatus = useSessionStore((s) => s.setOnboardingStatus);
  const logout = useSessionStore((s) => s.logout);

  const [data, setData] = useState<Onboarding | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await apiRequest<Onboarding>('/delivery/onboarding', { auth: true });
      setData(d);
      setDraft(draftFrom(d));
      setOnboardingStatus(d.onboarding_status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load your application');
    } finally {
      setLoading(false);
    }
  }, [setOnboardingStatus]);

  useEffect(() => {
    if (accessToken) load();
  }, [accessToken, load]);

  if (!accessToken) return <Redirect href="/login" />;

  const set = (key: string) => (value: string) => setDraft((prev) => ({ ...prev, [key]: value }));
  const fix = new Set(data?.resubmission_documents ?? []);
  const isCycle = draft.vehicle_type === 'cycle';

  const choosePhoto = (key: string) => {
    const pick = async (source: 'camera' | 'library') => {
      const perm = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', `Allow ${source === 'camera' ? 'camera' : 'photo'} access in Settings to add this photo.`);
        return;
      }
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (result.canceled) return;
      const asset = result.assets[0];
      setUploading(key);
      try {
        const url = await uploadImage(asset.uri, asset.mimeType ?? 'image/jpeg');
        setDraft((prev) => ({ ...prev, [key]: url }));
        // Saved straight away so an uploaded photo isn't lost if the app is closed before submitting.
        await apiRequest('/delivery/onboarding/details', { method: 'PUT', auth: true, body: { [key]: url } });
      } catch (err) {
        Alert.alert('Upload failed', err instanceof Error ? err.message : 'Please try again.');
      } finally {
        setUploading(null);
      }
    };
    Alert.alert('Add photo', undefined, [
      { text: 'Take photo', onPress: () => pick('camera') },
      { text: 'Choose from gallery', onPress: () => pick('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  // Only sends what has a value, so a partly filled draft can be saved screen by screen.
  const buildDetails = () => {
    const body: Record<string, unknown> = {};
    const text = ['aadhaar_number', 'pan_number', 'vehicle_type', 'vehicle_number', 'driving_license_number'];
    const photos = ['selfie_photo', 'aadhaar_photo', 'pan_photo', 'rc_photo', 'driving_license', 'driving_license_back', 'insurance_photo'];
    for (const k of [...text, ...photos]) if (draft[k]?.trim()) body[k] = draft[k].trim();
    for (const k of ['driving_license_expiry', 'vehicle_insurance_expiry']) {
      if (!draft[k]) continue;
      if (!DATE_RE.test(draft[k])) throw new Error('Enter dates as YYYY-MM-DD.');
      body[k] = toIso(draft[k]);
    }
    if (draft.address_line || draft.address_state || draft.address_pincode) {
      body.kyc_address = {
        address_line: draft.address_line, city: draft.address_city,
        state: draft.address_state, pincode: draft.address_pincode,
      };
    }
    if (draft.emergency_name || draft.emergency_phone) {
      body.emergency_contact = {
        name: draft.emergency_name, phone: draft.emergency_phone, relation: draft.emergency_relation || undefined,
      };
    }
    return body;
  };

  const saveDraft = async () => {
    await apiRequest('/delivery/onboarding/details', { method: 'PUT', auth: true, body: buildDetails() });
    // Bank details are only sent when something new was entered (the saved account number is masked).
    const hasBankInput = draft.bank_account_number || draft.bank_upi || (draft.bank_ifsc && !data?.bank);
    if (hasBankInput) {
      await apiRequest('/delivery/onboarding/bank', {
        method: 'PUT',
        auth: true,
        body: {
          account_holder_name: draft.bank_holder || undefined,
          account_number: draft.bank_account_number || undefined,
          ifsc_code: draft.bank_ifsc || undefined,
          bank_name: draft.bank_name,
          upi_id: draft.bank_upi || undefined,
        },
      });
    }
  };

  const run = async (submit: boolean) => {
    setError(null);
    setSaving(true);
    try {
      await saveDraft();
      if (submit) await apiRequest('/delivery/onboarding/submit', { method: 'POST', auth: true });
      await load();
      if (!submit) Alert.alert('Saved', 'Your details have been saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  // Dev only. Photos are placeholder URLs - the server just stores the string.
  const fillTestData = () => {
    const photo = (seed: string) => `https://picsum.photos/seed/${seed}/600/400`;
    const nextYear = `${new Date().getFullYear() + 1}-06-30`;
    setDraft((prev) => ({
      ...prev,
      selfie_photo: photo('selfie'),
      address_line: '12, 3rd Cross, Indiranagar',
      address_city: 'Bengaluru',
      address_state: 'Karnataka',
      address_pincode: '560038',
      emergency_name: 'Sunita Kumar',
      emergency_phone: '9876500001',
      emergency_relation: 'Mother',
      aadhaar_number: '123412341234',
      aadhaar_photo: photo('aadhaar'),
      pan_number: 'ABCDE1234F',
      pan_photo: photo('pan'),
      vehicle_type: prev.vehicle_type || 'bike',
      vehicle_number: 'KA01AB1234',
      rc_photo: photo('rc'),
      driving_license_number: 'KA0120210001234',
      driving_license_expiry: nextYear,
      driving_license: photo('dl-front'),
      driving_license_back: photo('dl-back'),
      insurance_photo: photo('insurance'),
      vehicle_insurance_expiry: nextYear,
      bank_holder: 'Ravi Kumar',
      bank_account_number: '123456789012',
      bank_ifsc: 'HDFC0001234',
      bank_name: 'HDFC Bank',
      bank_upi: '',
    }));
  };

  const signOut = () => {
    logout();
    router.replace('/login');
  };

  if (loading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator size="large" color={colors.primary.DEFAULT} />
      </SafeAreaView>
    );
  }

  const status = data?.onboarding_status;

  // Not editable: show where the application stands instead of the form.
  if (!data || !data.editable) {
    const messages: Record<string, { title: string; body: string }> = {
      submitted: { title: 'Application submitted', body: 'Your application is in the queue. We will review it shortly.' },
      under_review: { title: 'Under review', body: 'Your documents are being verified. This usually takes a short while.' },
      approved: { title: "You're approved", body: 'Your account is active. You can start taking deliveries.' },
      rejected: { title: 'Application rejected', body: data?.rejection_reason ?? 'Your application was not approved.' },
      suspended: { title: 'Account suspended', body: data?.suspension_reason ?? 'Your account is currently off duty. Contact support for help.' },
    };
    const m = messages[status ?? 'submitted'];
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-background px-8">
        <View className="mb-5 h-24 w-24 items-center justify-center rounded-full bg-primary-soft">
          <Ionicons
            name={status === 'approved' ? 'checkmark-circle' : status === 'rejected' || status === 'suspended' ? 'close-circle' : 'time'}
            size={52}
            color={status === 'rejected' || status === 'suspended' ? colors.danger.DEFAULT : status === 'approved' ? colors.success : colors.primary.DEFAULT}
          />
        </View>
        <Text className="mb-2 text-center text-2xl font-extrabold text-ink">{m.title}</Text>
        <Text className="mb-8 text-center text-base leading-6 text-muted">{m.body}</Text>
        {error ? <Text className="mb-4 text-center text-sm text-danger">{error}</Text> : null}
        <View className="w-full">
          {status === 'approved' ? (
            <Button label="Start delivering" onPress={() => router.replace('/')} />
          ) : (
            <Button label="Refresh status" onPress={load} />
          )}
        </View>
        <TouchableOpacity className="mt-5" onPress={signOut}>
          <Text className="text-sm font-medium text-muted">Log out</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['bottom']}>
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <View className="mb-5 rounded-b-[36px] bg-primary px-6 pb-8 pt-20">
          <View className="mb-3 h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
            <Ionicons name="document-text" size={24} color={colors.surface} />
          </View>
          <Text className="text-2xl font-extrabold text-white">Complete your application</Text>
          <Text className="mt-1 text-sm text-white/80">Add your details and documents, then submit for review.</Text>
        </View>

        <View className="px-4">
        {__DEV__ ? (
          <TouchableOpacity className="mb-4 rounded-2xl border border-dashed border-border py-2.5" onPress={fillTestData}>
            <Text className="text-center text-sm font-semibold text-muted">Fill test data</Text>
          </TouchableOpacity>
        ) : null}

        {status === 'resubmission_required' ? (
          <View className="mb-4 flex-row gap-3 rounded-2xl border border-danger-border bg-danger-soft p-4">
            <Ionicons name="alert-circle" size={22} color={colors.danger.DEFAULT} />
            <View className="flex-1">
              <Text className="text-sm font-semibold text-danger">Please fix the highlighted items and submit again.</Text>
              {data.resubmission_note ? <Text className="mt-1 text-sm text-danger">{data.resubmission_note}</Text> : null}
            </View>
          </View>
        ) : null}

        <Section title="Personal">
          <PhotoField label="Selfie" url={draft.selfie_photo} flagged={fix.has('selfie_photo')} uploading={uploading === 'selfie_photo'} onPick={() => choosePhoto('selfie_photo')} />
          <Input label="Address" value={draft.address_line} onChange={set('address_line')} flagged={fix.has('kyc_address')} />
          <Input label="City" value={draft.address_city} onChange={set('address_city')} flagged={fix.has('kyc_address')} />
          <Input label="State" value={draft.address_state} onChange={set('address_state')} flagged={fix.has('kyc_address')} />
          <Input label="Pincode" value={draft.address_pincode} onChange={set('address_pincode')} keyboardType="number-pad" flagged={fix.has('kyc_address')} />
          <Input label="Emergency contact name" value={draft.emergency_name} onChange={set('emergency_name')} capitalize="words" flagged={fix.has('emergency_contact')} />
          <Input label="Emergency contact phone" value={draft.emergency_phone} onChange={set('emergency_phone')} keyboardType="phone-pad" flagged={fix.has('emergency_contact')} />
          <Input label="Relation (optional)" value={draft.emergency_relation} onChange={set('emergency_relation')} />
        </Section>

        <Section title="ID proof">
          <Input label="Aadhaar number" value={draft.aadhaar_number} onChange={set('aadhaar_number')} keyboardType="number-pad" flagged={fix.has('aadhaar_number')} placeholder={data.aadhaar_number ?? '12-digit Aadhaar number'} />
          <PhotoField label="Aadhaar photo" url={draft.aadhaar_photo} flagged={fix.has('aadhaar_photo')} uploading={uploading === 'aadhaar_photo'} onPick={() => choosePhoto('aadhaar_photo')} />
          <Input label="PAN number" value={draft.pan_number} onChange={set('pan_number')} capitalize="characters" flagged={fix.has('pan_number')} />
          <PhotoField label="PAN photo" url={draft.pan_photo} flagged={fix.has('pan_photo')} uploading={uploading === 'pan_photo'} onPick={() => choosePhoto('pan_photo')} />
        </Section>

        <Section title="Vehicle">
          <Text className={`mb-1 text-xs font-semibold ${fix.has('vehicle_type') ? 'text-danger' : 'text-muted'}`}>Vehicle type</Text>
          <View className="mb-3 flex-row flex-wrap gap-2">
            {VEHICLE_TYPES.map((type) => (
              <Chip key={type} label={type} selected={draft.vehicle_type === type} onPress={() => set('vehicle_type')(type)} capitalize />
            ))}
          </View>
          {!isCycle && (
            <>
              <Input label="Registration number" value={draft.vehicle_number} onChange={set('vehicle_number')} capitalize="characters" flagged={fix.has('vehicle_number')} placeholder="e.g. KA01AB1234" />
              <PhotoField label="RC photo" url={draft.rc_photo} flagged={fix.has('rc_photo')} uploading={uploading === 'rc_photo'} onPick={() => choosePhoto('rc_photo')} />
            </>
          )}
        </Section>

        {!isCycle && (
          <>
            <Section title="Driving licence">
              <Input label="Licence number" value={draft.driving_license_number} onChange={set('driving_license_number')} capitalize="characters" flagged={fix.has('driving_license_number')} />
              <Input label="Expiry date (YYYY-MM-DD)" value={draft.driving_license_expiry} onChange={set('driving_license_expiry')} keyboardType="numbers-and-punctuation" flagged={fix.has('driving_license_expiry')} />
              <PhotoField label="Licence front" url={draft.driving_license} flagged={fix.has('driving_license')} uploading={uploading === 'driving_license'} onPick={() => choosePhoto('driving_license')} />
              <PhotoField label="Licence back" url={draft.driving_license_back} flagged={fix.has('driving_license_back')} uploading={uploading === 'driving_license_back'} onPick={() => choosePhoto('driving_license_back')} />
            </Section>

            <Section title="Insurance">
              <PhotoField label="Policy photo" url={draft.insurance_photo} flagged={fix.has('insurance_photo')} uploading={uploading === 'insurance_photo'} onPick={() => choosePhoto('insurance_photo')} />
              <Input label="Expiry date (YYYY-MM-DD)" value={draft.vehicle_insurance_expiry} onChange={set('vehicle_insurance_expiry')} keyboardType="numbers-and-punctuation" flagged={fix.has('vehicle_insurance_expiry')} />
            </Section>
          </>
        )}

        <Section title="Bank details (for payouts)">
          <Text className="mb-3 text-xs text-muted">Enter account number with IFSC, or a UPI ID.</Text>
          <Input label="Account holder name" value={draft.bank_holder} onChange={set('bank_holder')} capitalize="words" flagged={fix.has('bank_details')} />
          <Input label="Account number" value={draft.bank_account_number} onChange={set('bank_account_number')} keyboardType="number-pad" flagged={fix.has('bank_details')} placeholder={data.bank?.account_number ?? 'Account number'} />
          <Input label="IFSC code" value={draft.bank_ifsc} onChange={set('bank_ifsc')} capitalize="characters" flagged={fix.has('bank_details')} />
          <Input label="Bank name (optional)" value={draft.bank_name} onChange={set('bank_name')} capitalize="words" />
          <Input label="UPI ID (optional)" value={draft.bank_upi} onChange={set('bank_upi')} flagged={fix.has('bank_details')} placeholder="name@bank" />
        </Section>

        {error ? <Text className="mb-4 text-center text-sm text-danger">{error}</Text> : null}

        <View className="gap-3">
          <Button label="Save draft" variant="outline" disabled={saving} onPress={() => run(false)} />
          <Button label="Submit for review" loading={saving} onPress={() => run(true)} />
        </View>
        <TouchableOpacity className="mt-6 items-center" onPress={signOut}>
          <Text className="text-sm font-medium text-muted">Log out</Text>
        </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
