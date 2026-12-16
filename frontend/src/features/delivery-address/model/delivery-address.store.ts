import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { DeliveryAddress } from '../delivery-address.types';

type DeliveryAddressState = {
  address: DeliveryAddress;
  setAddress: (address: DeliveryAddress) => void;
};

const DEFAULT_ADDRESS: DeliveryAddress = { label: 'вул. Хрещатик, 22', lat: 50.4474, lng: 30.5223 };

export const useDeliveryAddressStore = create<DeliveryAddressState>()(
  persist(
    (set) => ({
      address: DEFAULT_ADDRESS,
      setAddress: (address) => set({ address }),
    }),
    {
      name: 'quickbite-delivery-address',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ address: state.address }),
      skipHydration: true,
    },
  ),
);
