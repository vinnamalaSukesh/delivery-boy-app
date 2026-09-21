import { apiRequest } from '@/lib/api';
import type {
  AcceptOfferResponse,
  FirebaseTokenResponse,
  LocationPingResponse,
  PartnerStatusPayload,
  StatusUpdateResponse,
} from '@/types/delivery';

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
