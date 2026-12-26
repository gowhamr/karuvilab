import { create } from 'zustand';

export interface PendingBase64Decode {
  data: string;
  filename?: string;
  mime?: string;
  fromQr?: boolean;
}

interface WorkflowState {
  pendingQrData: string | null;
  pendingBase64Decode: PendingBase64Decode | null;
  setPendingQrData: (data: string) => void;
  consumePendingQrData: () => string | null;
  setPendingBase64Decode: (payload: PendingBase64Decode) => void;
  consumePendingBase64Decode: () => PendingBase64Decode | null;
}

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  pendingQrData: null,
  pendingBase64Decode: null,
  setPendingQrData: (data: string) => set({ pendingQrData: data }),
  consumePendingQrData: () => {
    const data = get().pendingQrData;
    if (data !== null) {
      set({ pendingQrData: null });
    }
    return data;
  },
  setPendingBase64Decode: (payload: PendingBase64Decode) => set({ pendingBase64Decode: payload }),
  consumePendingBase64Decode: () => {
    const payload = get().pendingBase64Decode;
    if (payload !== null) {
      set({ pendingBase64Decode: null });
    }
    return payload;
  },
}));
