import { create } from 'zustand';

type DeliveryAddress = { label: string; lat: number; lng: number };

type DeliveryAddressState = {
  address: DeliveryAddress;
  setAddress: (address: DeliveryAddress) => void;
};

const DEFAULT_ADDRESS: DeliveryAddress = { label: 'вул. Хрещатик, 22', lat: 50.4474, lng: 30.5223 };

export const useDeliveryAddressStore = create<DeliveryAddressState>()((set) => ({
  address: DEFAULT_ADDRESS,
  setAddress: (address) => set({ address }),
}));
