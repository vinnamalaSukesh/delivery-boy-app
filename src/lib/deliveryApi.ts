import { apiRequest } from '@/lib/api';
import type {
  AcceptOfferResponse,
  ActiveDelivery,
  FirebaseTokenResponse,
  LocationPingResponse,
  PartnerStatusPayload,
  StatusUpdateResponse,
} from '@/types/delivery';

// Source of truth for "do I have an active delivery" - called on every app
// load instead of trusting any locally-persisted state, which can silently
// drift from the server (reassigned, cancelled, reset elsewhere).
export function getActiveOrder() {
  return apiRequest<{ active_order: ActiveDelivery | null }>('/delivery/active-order', {
    method: 'GET',
    auth: true,
  });
}

export function updatePartnerStatus(payload: PartnerStatusPayload) {
  return apiRequest<StatusUpdateResponse>('/delivery/status', { method: 'PUT', body: payload, auth: true });
}

export function pingLocation(lat: number, lng: number) {
  return apiRequest<LocationPingResponse>('/delivery/location', {
    method: 'POST',
    body: { lat, lng },
    auth: true,
  });
}

export function acceptOffer(restaurantOrderId: string) {
  return apiRequest<AcceptOfferResponse>(`/delivery/orders/${restaurantOrderId}/accept`, {
    method: 'POST',
    auth: true,
  });
}

export function rejectOffer(restaurantOrderId: string) {
  return apiRequest<{ message: string }>(`/delivery/orders/${restaurantOrderId}/reject`, {
    method: 'POST',
    auth: true,
  });
}

export function cancelAcceptedDelivery(restaurantOrderId: string) {
  return apiRequest<{ message: string; status: string }>(`/delivery/orders/${restaurantOrderId}/cancel`, {
    method: 'POST',
    auth: true,
  });
}

export function markPickedUp(restaurantOrderId: string) {
  return apiRequest<{ message: string; status: string }>(`/delivery/orders/${restaurantOrderId}/picked-up`, {
    method: 'PUT',
    auth: true,
  });
}

export function markDelivered(restaurantOrderId: string, otp: string) {
  return apiRequest<{ message: string; status: string }>(`/delivery/orders/${restaurantOrderId}/delivered`, {
    method: 'PUT',
    body: { otp },
    auth: true,
  });
}

export function getFirebaseToken() {
  return apiRequest<FirebaseTokenResponse>('/auth/firebase-token', { method: 'GET', auth: true });
}
