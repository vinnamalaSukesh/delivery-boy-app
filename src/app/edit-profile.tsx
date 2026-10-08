import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, ApiError } from '@/lib/api';
import { uploadImage } from '@/lib/uploadFile';
import { useSessionStore } from '@/store/session';
import { Button, Field } from '@/components/ui';
import { colors } from '@/theme';
import type { PartnerProfile } from '@/types/onboarding';

type Form = {
  name: string;
  email: string;
  profile_pic: string;
  vehicle_model: string;
  emergency_name: string;
  emergency_phone: string;
  emergency_relation: string;
};

const EMPTY_FORM: Form = {
  name: '', email: '', profile_pic: '', vehicle_model: '', emergency_name: '', emergency_phone: '', emergency_relation: '',
};

const formFrom = (p: PartnerProfile): Form => ({
  name: p.account.name ?? '',
  email: p.account.email ?? '',
  profile_pic: p.account.profile_pic ?? '',
  vehicle_model: p.vehicle_model ?? '',
  emergency_name: p.emergency_contact?.name ?? '',
  emergency_phone: p.emergency_contact?.phone ?? '',
  emergency_relation: p.emergency_contact?.relation ?? '',
});

export default function EditProfileScreen() {
  const router = useRouter();
  const accessToken = useSessionStore((s) => s.accessToken);

  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    apiRequest<PartnerProfile>('/delivery/profile', { auth: true })
      .then((p) => setForm(formFrom(p)))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load your profile'))
      .finally(() => setLoading(false));
  }, [accessToken]);

  if (!accessToken) return <Redirect href="/login" />;

  const set = (key: keyof Form) => (value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const pickPhoto = (source: 'camera' | 'library') => async () => {
    const perm = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', `Allow ${source === 'camera' ? 'camera' : 'photo'} access in Settings to change your photo.`);
      return;
    }
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ quality: 0.7, allowsEditing: true, aspect: [1, 1] })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
    if (result.canceled) return;
    const asset = result.assets[0];
    setUploading(true);
    try {
      set('profile_pic')(await uploadImage(asset.uri, asset.mimeType ?? 'image/jpeg'));
    } catch (err) {
      Alert.alert('Upload failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const changePhoto = () =>
    Alert.alert('Profile photo', undefined, [
      { text: 'Take photo', onPress: pickPhoto('camera') },
      { text: 'Choose from gallery', onPress: pickPhoto('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const save = async () => {
    setError(null);
    const hasContact = form.emergency_name.trim() || form.emergency_phone.trim();
    if (!form.name.trim()) return setError('Enter your name.');
    if (hasContact && (!form.emergency_name.trim() || !/^\d{10}$/.test(form.emergency_phone.trim()))) {
      return setError('Emergency contact needs a name and a 10-digit phone number.');
    }

    const body: Record<string, unknown> = { name: form.name.trim() };
    if (form.email.trim()) body.email = form.email.trim();
    if (form.profile_pic) body.profile_pic = form.profile_pic;
    if (form.vehicle_model.trim()) body.vehicle_model = form.vehicle_model.trim();
    if (hasContact) {
      body.emergency_contact = {
        name: form.emergency_name.trim(),
        phone: form.emergency_phone.trim(),
        relation: form.emergency_relation.trim() || undefined,
      };
    }

    setSaving(true);
    try {
      await apiRequest('/delivery/profile', { method: 'PUT', auth: true, body });
      router.back();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save your changes');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator size="large" color={colors.primary.DEFAULT} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['bottom']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View className="items-center rounded-b-[36px] bg-primary px-6 pb-10 pt-16">
          <Pressable onPress={() => router.back()} hitSlop={12} className="absolute left-5 top-14">
            <Ionicons name="chevron-back" size={26} color={colors.surface} />
          </Pressable>
          <Text className="mb-5 text-lg font-bold text-white">Edit profile</Text>
          <Pressable onPress={changePhoto} disabled={uploading}>
            <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-white/40 bg-surface">
              {uploading ? (
                <ActivityIndicator color={colors.primary.DEFAULT} />
              ) : form.profile_pic ? (
                <Image source={{ uri: form.profile_pic }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              ) : (
                <Ionicons name="person" size={46} color={colors.primary.DEFAULT} />
              )}
            </View>
            <View className="absolute bottom-0 right-0 h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-ink">
              <Ionicons name="camera" size={14} color={colors.surface} />
            </View>
          </Pressable>
        </View>

        <View className="-mt-4 mx-4 gap-4 rounded-3xl bg-surface p-5 shadow-lg shadow-ink/10">
          <Field label="Full name" value={form.name} onChangeText={set('name')} autoCapitalize="words" placeholder="Your name" />
          <Field
            label="Email (optional)"
            value={form.email}
            onChangeText={set('email')}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="name@example.com"
          />
          <Field label="Vehicle model (optional)" value={form.vehicle_model} onChangeText={set('vehicle_model')} placeholder="e.g. Honda Activa" />

          <Text className="mt-2 text-base font-bold text-ink">Emergency contact</Text>
          <Field label="Name" value={form.emergency_name} onChangeText={set('emergency_name')} autoCapitalize="words" />
          <Field label="Phone" value={form.emergency_phone} onChangeText={set('emergency_phone')} keyboardType="number-pad" maxLength={10} />
          <Field label="Relation (optional)" value={form.emergency_relation} onChangeText={set('emergency_relation')} />

          <Text className="text-xs text-muted">
            Documents, address and bank details can only be changed through verification. Contact support to update them.
          </Text>

          {error ? <Text className="text-center text-sm text-danger">{error}</Text> : null}

          <Button label="Save changes" loading={saving} disabled={uploading} onPress={save} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
