export type OnboardingStatus =
  | 'pending_details'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'resubmission_required'
  | 'suspended';

export const VEHICLE_TYPES = ['bike', 'scooter', 'cycle', 'ev'] as const;

export interface Onboarding {
  id: string;
  onboarding_status: OnboardingStatus;
  editable: boolean;
  missing_fields: string[];
  city: string;
  rejection_reason: string | null;
  resubmission_documents: string[];
  resubmission_note: string | null;
  suspension_reason: string | null;
  selfie_photo: string | null;
  kyc_address: { address_line: string; city: string; state: string; pincode: string } | null;
  emergency_contact: { name: string; phone: string; relation?: string | null } | null;
  aadhaar_number: string | null; // masked by the server
  aadhaar_photo: string | null;
  pan_number: string | null;
  pan_photo: string | null;
  vehicle_type: string;
  vehicle_number: string | null;
  rc_photo: string | null;
  driving_license_number: string | null;
  driving_license: string | null; // front photo
  driving_license_back: string | null;
  driving_license_expiry: string | null;
  insurance_photo: string | null;
  vehicle_insurance_expiry: string | null;
  bank: {
    account_holder_name: string;
    account_number: string; // masked by the server
    ifsc_code: string;
    bank_name: string;
    upi_id: string | null;
  } | null;
}

// GET /delivery/profile - the onboarding data plus account details and stats.
export interface PartnerProfile extends Onboarding {
  account: {
    name: string | null;
    phone: string | null;
    email: string | null;
    profile_pic: string | null;
    joined_at: string | null;
  };
  region_name: string | null;
  submitted_at: string | null;
  vehicle_model: string | null;
  kyc_status: string;
  payout_account_status: string;
  stats: {
    rating: number;
    review_count: number;
    total_trips: number;
    acceptance_rate: number;
    cancellation_rate: number;
    avg_delivery_time: number;
    today_earnings: number;
    floating_cash: number;
    payout_frequency: string | null;
  };
}
