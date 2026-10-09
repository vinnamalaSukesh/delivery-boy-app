import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useSessionStore } from '@/store/session';
import { useDeliveryStore } from '@/store/delivery';
import { signOutOfFirebase } from '@/lib/firebase';
import { apiRequest, ApiError } from '@/lib/api';
import { Button, Stat } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { unregisterPush } from '@/lib/notifications';
import { colors } from '@/theme';
import type { PartnerProfile } from '@/types/onboarding';

const titleCase = (value: string | null | undefined) =>
  value ? value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : null;

const isExpired = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() < Date.now() : false);

function Section({ title, icon, children }: { title: string; icon: keyof typeof Ionicons.glyphMap; children: React.ReactNode }) {
  return (
    <View className="mx-4 mb-4 rounded-3xl bg-surface p-5 shadow-lg shadow-ink/10">
      <View className="mb-3 flex-row items-center gap-2">
        <Ionicons name={icon} size={18} color={colors.primary.DEFAULT} />
        <Text className="text-base font-bold text-ink">{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Row({ label, value, warn }: { label: string; value: string | null | undefined; warn?: boolean }) {
  return (
    <View className="flex-row items-start justify-between gap-4 border-b border-border py-2.5">
      <Text className="text-sm text-muted">{label}</Text>
      <Text className={`flex-1 text-right text-sm font-semibold ${warn ? 'text-danger' : 'text-ink'}`}>{value || '—'}</Text>
    </View>
  );
}

function StatusBadge({ label, tone }: { label: string; tone: 'good' | 'warn' | 'neutral' }) {
  const box = tone === 'good' ? 'bg-primary-soft' : tone === 'warn' ? 'bg-danger-soft' : 'bg-background';
  const text = tone === 'good' ? 'text-primary-dark' : tone === 'warn' ? 'text-danger' : 'text-muted';
  return (
    <View className={`rounded-full px-3 py-1 ${box}`}>
      <Text className={`text-xs font-bold ${text}`}>{label}</Text>
    </View>
  );
}

function DocThumb({ label, url }: { label: string; url: string | null }) {
  return (
    <View className="w-[31%] gap-1">
      <View className="aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
        {url ? (
          <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        ) : (
          <Ionicons name="image-outline" size={20} color={colors.subtle} />
        )}
      </View>
      <Text className="text-center text-[11px] text-muted" numberOfLines={1}>{label}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const { phone, logout } = useSessionStore();
  const { clearActiveOrder } = useDeliveryStore();

  const [profile, setProfile] = useState<PartnerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    return apiRequest<PartnerProfile>('/delivery/profile', { auth: true })
      .then((data) => {
        setProfile(data);
        setError(null);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load your profile'))
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }, []);

  // On every focus (not just mount) so edits made on the edit screen show up on return.
  useFocusEffect(
    useCallback(() => {
      // Not awaited: state is only set once the request settles, never synchronously here.
      void load();
    }, [load]),
  );

  const handleLogout = async () => {
    // Needs the still-valid session, so it goes before logout(); a failure must not block logging out.
    await unregisterPush().catch(() => {});
    signOutOfFirebase().catch(() => {});
    clearActiveOrder();
    logout();
  };

  if (loading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={colors.primary.DEFAULT} />
      </SafeAreaView>
    );
  }

  const stats = profile?.stats;
  const name = profile?.account.name || 'Delivery partner';
  const avatar = profile?.account.profile_pic || profile?.selfie_photo;
  const address = profile?.kyc_address;
  const bank = profile?.bank;
  const licenceExpired = isExpired(profile?.driving_license_expiry);
  const insuranceExpired = isExpired(profile?.vehicle_insurance_expiry);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['bottom']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.surface}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
      >
        <View className="items-center rounded-b-[36px] bg-primary px-6 pb-16 pt-20">
          <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-white/40 bg-surface">
            {avatar ? (
              <Image source={{ uri: avatar }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
            ) : (
              <Ionicons name="person" size={46} color={colors.primary.DEFAULT} />
            )}
          </View>
          <Text className="mt-4 text-xl font-extrabold text-white">{name}</Text>
          <Text className="mt-1 text-sm text-white/80">{profile?.account.phone ?? phone}</Text>
          {profile ? (
            <View className="mt-3">
              <StatusBadge
                label={(titleCase(profile.onboarding_status) ?? '').toUpperCase()}
                tone={profile.onboarding_status === 'approved' ? 'good' : 'warn'}
              />
            </View>
          ) : null}
        </View>

        {error ? (
          <View className="mx-4 mt-4 rounded-2xl border border-danger-border bg-danger-soft p-4">
            <Text className="text-sm text-danger">{error}</Text>
            <Text className="mt-1 text-xs text-muted">Pull down to try again.</Text>
          </View>
        ) : null}

        {profile && stats ? (
          <>
            <View className="-mt-8 mx-4 mb-4 flex-row rounded-3xl bg-surface p-5 shadow-lg shadow-ink/10">
              <Stat label="Rating" value={stats.review_count ? stats.rating.toFixed(1) : '—'} />
              <Stat label="Trips" value={String(stats.total_trips)} />
              <Stat label="Today" value={`₹${stats.today_earnings.toFixed(0)}`} tone="good" />
            </View>

            <Section title="Performance" icon="speedometer">
              <Row label="Reviews" value={String(stats.review_count)} />
              <Row label="Acceptance rate" value={`${stats.acceptance_rate.toFixed(0)}%`} />
              <Row label="Cancellation rate" value={`${stats.cancellation_rate.toFixed(0)}%`} />
              <Row label="Avg delivery time" value={stats.avg_delivery_time ? `${stats.avg_delivery_time.toFixed(0)} min` : null} />
            </Section>

            <Section title="Earnings & payouts" icon="wallet">
              <Row label="Today's earnings" value={`₹${stats.today_earnings.toFixed(2)}`} />
              <Row label="Cash in hand" value={`₹${stats.floating_cash.toFixed(2)}`} />
              <Row label="Payout frequency" value={titleCase(stats.payout_frequency)} />
              <Row label="Payout account" value={titleCase(profile.payout_account_status)} />
            </Section>

            <Section title="Personal" icon="person-circle">
              <Row label="Name" value={profile.account.name} />
              <Row label="Phone" value={profile.account.phone} />
              <Row label="Email" value={profile.account.email} />
              <Row label="Service area" value={profile.region_name ?? profile.city} />
              <Row label="Joined" value={formatDate(profile.account.joined_at)} />
              <Row
                label="Address"
                value={address ? `${address.address_line}, ${address.city}, ${address.state} ${address.pincode}` : null}
              />
            </Section>

            <Section title="Emergency contact" icon="call">
              <Row label="Name" value={profile.emergency_contact?.name} />
              <Row label="Phone" value={profile.emergency_contact?.phone} />
              <Row label="Relation" value={profile.emergency_contact?.relation} />
            </Section>

            <Section title="Vehicle" icon="bicycle">
              <Row label="Type" value={titleCase(profile.vehicle_type)} />
              <Row label="Registration" value={profile.vehicle_number} />
              <Row label="Model" value={profile.vehicle_model} />
              <Row label="Licence number" value={profile.driving_license_number} />
              <Row
                label="Licence expiry"
                value={`${formatDate(profile.driving_license_expiry) ?? '—'}${licenceExpired ? ' (expired)' : ''}`}
                warn={licenceExpired}
              />
              <Row
                label="Insurance expiry"
                value={`${formatDate(profile.vehicle_insurance_expiry) ?? '—'}${insuranceExpired ? ' (expired)' : ''}`}
                warn={insuranceExpired}
              />
            </Section>

            <Section title="Identity & KYC" icon="shield-checkmark">
              <Row label="Aadhaar" value={profile.aadhaar_number} />
              <Row label="PAN" value={profile.pan_number} />
              <Row label="KYC status" value={titleCase(profile.kyc_status)} />
              <Row label="Application" value={formatDate(profile.submitted_at)} />
              <View className="mt-3 flex-row flex-wrap justify-between gap-y-3">
                <DocThumb label="Selfie" url={profile.selfie_photo} />
                <DocThumb label="Aadhaar" url={profile.aadhaar_photo} />
                <DocThumb label="PAN" url={profile.pan_photo} />
                <DocThumb label="RC" url={profile.rc_photo} />
                <DocThumb label="Licence front" url={profile.driving_license} />
                <DocThumb label="Licence back" url={profile.driving_license_back} />
                <DocThumb label="Insurance" url={profile.insurance_photo} />
              </View>
            </Section>

            <Section title="Bank details" icon="card">
              <Row label="Account holder" value={bank?.account_holder_name} />
              <Row label="Account number" value={bank?.account_number} />
              <Row label="IFSC" value={bank?.ifsc_code} />
              <Row label="Bank" value={bank?.bank_name} />
              <Row label="UPI ID" value={bank?.upi_id} />
            </Section>
          </>
        ) : null}

        <View className="mx-4 mt-2 gap-3">
          {profile ? <Button label="Edit profile" variant="outline" onPress={() => router.push('/edit-profile')} /> : null}
          <Button label="Log out" variant="danger" onPress={handleLogout} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
