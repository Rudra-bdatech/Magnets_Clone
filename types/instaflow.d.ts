export interface InstaFlowIdentityPayload {
  name: string;
  email: string;
  hash: string;
}

export interface InstaFlowChatAPI {
  identify: (payload: InstaFlowIdentityPayload) => void;
  reset: () => void;
}

declare global {
  interface Window {
    InstaFlowChat?: InstaFlowChatAPI;
  }
}
