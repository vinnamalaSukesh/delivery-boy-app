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
  vehicle_number: string;
  vehicle_type: string;
  driving_license: string;
  driving_liscence_number: string;
}

export interface RegisterDeliveryPartnerResponse {
  message: string;
  delivery_partner_id: string;
}