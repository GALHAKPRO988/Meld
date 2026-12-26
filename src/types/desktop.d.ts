interface MeldAuthStatus {
  connected: boolean;
  email?: string;
  name?: string;
}

/** Native features, present only in the Windows app (see src/lib/desktop.ts). */
interface Window {
  meldUpdater?: {
    installLatest(): Promise<boolean>;
    onDownloadProgress(callback: (progress: { percent: number }) => void): () => void;
  };
  meldWindow?: {
    minimize(): void;
    toggleMaximize(): void;
    close(): void;
    isMaximized(): Promise<boolean>;
    onMaximizeChange(callback: (maximized: boolean) => void): () => void;
  };
  meldOpenAIAuth?: {
    signIn(): Promise<MeldAuthStatus>;
    getStatus(): Promise<MeldAuthStatus>;
    getAccessToken(): Promise<string | null>;
    listModels(): Promise<{ id: string; label: string }[]>;
    signOut(): Promise<MeldAuthStatus>;
  };
}
