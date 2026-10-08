import type { OnboardingStatus } from '@/types/onboarding';

export interface SendOtpResponse {
  message: string;
  expires_in: number;
}

export interface VerifyOtpResponse {
  message: string;
  user_id: string;
  access_token: string;
  refresh_token: string;
  needs_registration: boolean;
  onboarding_status: OnboardingStatus | null;
}

export interface RefreshTokenResponse {
  message: string;
  access_token: string;
  refresh_token: string;
}

export interface RegisterDeliveryPartnerPayload {
  name: string;
  phone: string;
  city: string;
  vehicle_type: string;
  region_id: string;
}

export interface SignupRegion {
  id: string;
  name: string;
  description: string;
}

export interface SignupRegionsResponse {
  regions: SignupRegion[];
  suggested_region_id: string | null;
}

export interface RegisterDeliveryPartnerResponse {
  message: string;
  delivery_partner_id: string;
  onboarding_status: OnboardingStatus;
  region_id: string | null;
}