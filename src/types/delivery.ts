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
  round: number;
}

export type ActiveDeliveryStage = 'assigned' | 'out_for_delivery';

export interface ActiveDelivery extends DeliveryOffer {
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
