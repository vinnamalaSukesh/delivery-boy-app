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
// /delivery_offers/{partnerId}/{restaurantOrderId} in Firebase RTDB.
export interface DeliveryOffer {
  restaurant_order_id: string;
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
}

export type ActiveDeliveryStage = 'assigned' | 'out_for_delivery';

// Deliberately not extending DeliveryOffer - this is re-fetched directly
// from GET /delivery/active-order on every app load (never persisted to
// storage - see store/delivery.ts), and the backend has no reason to
// recompute offer-only fields like payout/ETA/route for an order that's
// already been accepted.
export interface ActiveDelivery {
  restaurant_order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  pickup: { lat: number; lng: number; address: string | null };
  drop: { lat: number | null; lng: number | null; address: string | null };
  stage: ActiveDeliveryStage;
}

export interface AcceptOfferResponse {
  message: string;
  restaurant_order_id: string;
  status: string;
}

export interface FirebaseTokenResponse {
  firebase_token: string | null;
  uid: string;
}
