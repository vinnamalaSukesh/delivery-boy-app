export type PartnerAvailability = 'online' | 'offline' | 'busy';

export interface PartnerStatusPayload {
  status: 'online' | 'offline';
  lng?: number;
  lat?: number;
}

export interface StatusUpdateResponse {
  message: string;
  partner_id: string;
  status: string;
}

export interface LocationPingResponse {
  message: string;
  partner_id: string;
}

// Mirrors the offer node the backend writes to
// /delivery_offers/{partnerId}/{orderId} in Firebase RTDB.
export interface DeliveryOffer {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  pickup: { lat: number; lng: number; address: string | null };
  drop: { lat: number | null; lng: number | null; address: string | null };
  distance_km: number;
  payout_amount: number;
  eta_minutes: number | null;
  route_distance_km: number | null;
  route_polyline: string | null;
  round: number;
  offered_at: string;
  timeout_seconds?: number; // absent on offers written before this field existed
}

export const DEFAULT_OFFER_TIMEOUT_SECONDS = 20;

// GET /delivery/deliveries
export interface DeliveryHistoryItem {
  order_id: string;
  restaurant_name: string | null;
  drop_address: string | null;
  payout_amount: number;
  delivered_at: string;
  picked_up_at: string | null;
}

export interface DeliveryHistoryResponse {
  summary: { total_deliveries: number; total_earned: number };
  has_more: boolean;
  deliveries: DeliveryHistoryItem[];
}

// GET /delivery/reviews
export interface DeliveryReview {
  id: string;
  rating: number;
  text: string | null;
  customer_name: string;
  created_at: string;
}

export interface DeliveryReviewsResponse {
  summary: { average: number; total: number; distribution: Record<string, number> };
  has_more: boolean;
  reviews: DeliveryReview[];
}

export type ActiveDeliveryStage = 'assigned' | 'out_for_delivery';

// Deliberately not extending DeliveryOffer - this is re-fetched directly
// from GET /delivery/active-order on every app load (never persisted to
// storage - see store/delivery.ts), and the backend has no reason to
// recompute offer-only fields like payout/ETA/route for an order that's
// already been accepted.
export interface ActiveDelivery {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  pickup: { lat: number; lng: number; address: string | null };
  drop: { lat: number | null; lng: number | null; address: string | null };
  stage: ActiveDeliveryStage;
  // Who to call at the drop - the buyer or someone they named (e.g. a gift receiver).
  // Only sent by the active-order endpoint, so absent right after accepting and on old orders.
  contact_name?: string | null;
  contact_phone?: string | null;
}

export interface AcceptOfferResponse {
  message: string;
  order_id: string;
  status: string;
}

export interface FirebaseTokenResponse {
  firebase_token: string | null;
  uid: string;
}
