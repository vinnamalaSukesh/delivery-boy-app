import { apiRequest } from '@/lib/api';
import type {
  AcceptOfferResponse,
  ActiveDelivery,
  DeliveryHistoryResponse,
  DeliveryReviewsResponse,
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

export function acceptOffer(orderId: string) {
  return apiRequest<AcceptOfferResponse>(`/delivery/orders/${orderId}/accept`, {
    method: 'POST',
    auth: true,
  });
}

export function rejectOffer(orderId: string) {
  return apiRequest<{ message: string }>(`/delivery/orders/${orderId}/reject`, {
    method: 'POST',
    auth: true,
  });
}

export function cancelAcceptedDelivery(orderId: string) {
  return apiRequest<{ message: string; status: string }>(`/delivery/orders/${orderId}/cancel`, {
    method: 'POST',
    auth: true,
  });
}

export function markPickedUp(orderId: string) {
  return apiRequest<{ message: string; status: string }>(`/delivery/orders/${orderId}/picked-up`, {
    method: 'PUT',
    auth: true,
  });
}

export function markDelivered(orderId: string, otp: string) {
  return apiRequest<{ message: string; status: string }>(`/delivery/orders/${orderId}/delivered`, {
    method: 'PUT',
    body: { otp },
    auth: true,
  });
}

export const PAGE_SIZE = 20;

export function getDeliveryHistory(skip: number) {
  return apiRequest<DeliveryHistoryResponse>(`/delivery/deliveries?skip=${skip}&limit=${PAGE_SIZE}`, {
    method: 'GET',
    auth: true,
  });
}

export function getMyReviews(skip: number) {
  return apiRequest<DeliveryReviewsResponse>(`/delivery/reviews?skip=${skip}&limit=${PAGE_SIZE}`, {
    method: 'GET',
    auth: true,
  });
}

export function getFirebaseToken() {
  return apiRequest<FirebaseTokenResponse>('/auth/firebase-token', { method: 'GET', auth: true });
}
